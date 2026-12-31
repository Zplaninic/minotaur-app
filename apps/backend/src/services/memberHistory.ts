import { FIRST_MONTH, weekday, type MemberHistoryGroup, type MemberHistoryResponse } from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { monthStart, toIsoDate, toTimeOfDay } from "./dates.js";
import { toMonthMemberSubscription, type DiscountOptions } from "./memberMonths.js";
import { requireDbId, toApiId } from "./ids.js";
import { countedMonthWhere, loadAttendedDays, visiblePayment } from "./monthCost.js";

const groupSelect = {
  id: true,
  days: true,
  from: true,
  to: true,
  ageFrom: true,
  ageTo: true,
  deletedAt: true,
  owner: { select: { id: true, name: true, surname: true } },
} satisfies Prisma.GroupSelect;

type GroupRow = Prisma.GroupGetPayload<{ select: typeof groupSelect }>;

const toHistoryGroup = (group: GroupRow): MemberHistoryGroup => ({
  id: toApiId(group.id),
  owner: { id: toApiId(group.owner.id), name: group.owner.name, surname: group.owner.surname },
  days: weekday.options.filter((day) => group.days.includes(day)),
  from: toTimeOfDay(group.from),
  to: toTimeOfDay(group.to),
  ageFrom: group.ageFrom,
  ageTo: group.ageTo,
  archived: group.deletedAt !== null,
});

const asc: Prisma.SortOrder = "asc";

// The order of the groups list: by trainer, then by start time.
const groupOrder = [
  { group: { owner: { name: asc } } },
  { group: { owner: { surname: asc } } },
  { group: { from: asc } },
  { groupId: asc },
];

// Counts by group and month, e.g. "12:2026-11".
const countKey = (groupId: number, date: Date): string => `${groupId}:${toIsoDate(date).slice(0, 7)}`;

const countBy = (keys: readonly string[]): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const key of keys) {
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
};

// A member's current groups and every month from FIRST_MONTH on that
// they were on a roster or paid for, newest first, with how many of each group's sessions they attended.
export const getMemberHistory = async (
  db: Db,
  orgId: number,
  memberId: string,
  options: DiscountOptions = {},
): Promise<MemberHistoryResponse> => {
  const memberDbId = requireDbId(memberId, "Member not found");
  const member = await db.member.findUnique({
    where: { id: memberDbId, orgId, deletedAt: null },
    select: {
      groupMemberships: {
        where: { group: { deletedAt: null } },
        select: { group: { select: groupSelect } },
        orderBy: groupOrder,
      },
      months: {
        where: { month: { gte: monthStart(FIRST_MONTH) }, ...countedMonthWhere },
        select: {
          month: true,
          subscriptionPrice: true,
          discountPercent: true,
          subscriptionSessionsPerWeek: true,
          subscription: { select: { id: true, name: true, billing: true } },
          paid: true,
          paidAmount: true,
          waived: true,
          waivedReason: true,
          comment: true,
          rosters: { select: { group: { select: groupSelect } }, orderBy: groupOrder },
        },
        orderBy: { month: "desc" },
      },
    },
  });
  if (!member) {
    throw new AppError("NOT_FOUND", 404, "Member not found");
  }

  const groupIds = [...new Set(member.months.flatMap((row) => row.rosters.map((roster) => roster.group.id)))];
  const [sessions, ticks, attendedDays] = await Promise.all([
    db.trainingSession.findMany({ where: { groupId: { in: groupIds } }, select: { groupId: true, date: true } }),
    db.attendance.findMany({
      where: { memberId: memberDbId, session: { groupId: { in: groupIds } } },
      select: { session: { select: { groupId: true, date: true } } },
    }),
    loadAttendedDays(
      db,
      member.months.some((row) => row.subscription?.billing === "daily") ? [memberDbId] : [],
      { from: FIRST_MONTH },
    ),
  ]);
  const sessionCounts = countBy(sessions.map((session) => countKey(session.groupId, session.date)));
  const attendedCounts = countBy(ticks.map(({ session }) => countKey(session.groupId, session.date)));

  return {
    groups: member.groupMemberships.map(({ group }) => toHistoryGroup(group)),
    months: member.months.map((row) => {
      const subscription = toMonthMemberSubscription(
        row,
        attendedDays({ memberId: memberDbId, month: row.month }),
        options,
      );
      return {
        month: toIsoDate(row.month).slice(0, 7),
        subscription,
        ...visiblePayment(row, subscription?.amount ?? 0, options.withDiscounts === true),
        waivedReason: options.withDiscounts ? row.waivedReason : null,
        comment: row.comment,
        groups: row.rosters.map(({ group }) => ({
          group: toHistoryGroup(group),
          sessions: sessionCounts.get(countKey(group.id, row.month)) ?? 0,
          attended: attendedCounts.get(countKey(group.id, row.month)) ?? 0,
        })),
      };
    }),
  };
};
