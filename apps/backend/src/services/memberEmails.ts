import type { MemberEmailsQuery, MemberEmailsResponse } from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { monthStart } from "./dates.js";
import { requireDbId, toApiId } from "./ids.js";
import { getSubscriptionSummary, listOverduePayments } from "./subscriptions.js";

const requireGroupId = async (db: Db, orgId: number, groupId: string): Promise<number> => {
  const id = requireDbId(groupId, "Group not found");
  const group = await db.group.findUnique({ where: { id, orgId, deletedAt: null }, select: { id: true } });
  if (!group) {
    throw new AppError("NOT_FOUND", 404, "Group not found");
  }
  return id;
};

type UnpaidMonth = { memberId: number; month: Date };

// The same members the payment summary and the overdue list show as unpaid.
const loadUnpaidMonths = async (
  db: Db,
  orgId: number,
  query: Exclude<MemberEmailsQuery, { payment: "all" }>,
  today: string,
): Promise<UnpaidMonth[]> => {
  const toDb = (id: string) => requireDbId(id, "Member not found");
  if (query.payment === "unpaid") {
    const { unpaidMembers } = await getSubscriptionSummary(db, orgId, query.month);
    return unpaidMembers.map((member) => ({ memberId: toDb(member.id), month: monthStart(query.month) }));
  }
  const { items } = await listOverduePayments(db, orgId, today);
  return items.flatMap((item) =>
    item.months.map(({ month }) => ({ memberId: toDb(item.id), month: monthStart(month) })),
  );
};

const matchingWhere = async (
  db: Db,
  orgId: number,
  query: MemberEmailsQuery,
  today: string,
): Promise<Prisma.MemberWhereInput> => {
  const groupId = query.groupId === undefined ? undefined : await requireGroupId(db, orgId, query.groupId);
  const inGroup = groupId === undefined ? {} : { groupId };
  if (query.payment === "all") {
    return { monthMemberships: { some: { month: monthStart(query.month), ...inGroup } } };
  }
  const unpaid = await loadUnpaidMonths(db, orgId, query, today);
  if (groupId === undefined) {
    return { id: { in: unpaid.map((row) => row.memberId) } };
  }
  // On the group's roster in a month they have not paid.
  const rosters = await db.groupMonthMember.findMany({
    where: { groupId, OR: unpaid },
    select: { memberId: true },
  });
  return { id: { in: rosters.map((row) => row.memberId) } };
};

// Blank means no email.
const normalizeEmail = (email: string | null): string => (email ?? "").trim().toLowerCase();

// Emails for writing to the members the filters match: their guardians', or
// their own when no guardian has one. today is YYYY-MM-DD at the gym.
export const listMemberEmails = async (
  db: Db,
  orgId: number,
  query: MemberEmailsQuery,
  today: string,
): Promise<MemberEmailsResponse> => {
  const members = await db.member.findMany({
    where: { orgId, deletedAt: null, AND: [await matchingWhere(db, orgId, query, today)] },
    select: {
      id: true,
      name: true,
      surname: true,
      email: true,
      guardians: { select: { guardian: { select: { email: true } } } },
    },
    orderBy: [{ name: "asc" }, { surname: "asc" }, { id: "asc" }],
  });
  const rows = members.map((member) => {
    const guardianEmails = member.guardians.map(({ guardian }) => normalizeEmail(guardian.email)).filter(Boolean);
    const emails = guardianEmails.length > 0 ? guardianEmails : [normalizeEmail(member.email)].filter(Boolean);
    return { member, emails };
  });
  return {
    memberCount: rows.length,
    emails: [...new Set(rows.flatMap((row) => row.emails))].toSorted(),
    membersWithoutEmail: rows
      .filter((row) => row.emails.length === 0)
      .map(({ member }) => ({ id: toApiId(member.id), name: member.name, surname: member.surname })),
  };
};
