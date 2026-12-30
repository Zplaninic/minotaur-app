import {
  FIRST_MONTH,
  type ListSubscriptionsResponse,
  type Month,
  type OverduePaymentsResponse,
  type SubscriptionBilling,
  type SubscriptionBody,
  type SubscriptionResponse,
  type SubscriptionSummaryResponse,
} from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { diff, hasChanges, initial, recordEvent, type Actor } from "./audit.js";
import { monthOf, monthRange, monthStart, toIsoDate } from "./dates.js";
import { toApiId, toDbId } from "./ids.js";
import { countedMonthWhere, loadAttendedDays, monthCost, monthPayment } from "./monthCost.js";

const subscriptionSelect = {
  id: true,
  name: true,
  billing: true,
  sessionsPerWeek: true,
  price: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.SubscriptionSelect;

type SubscriptionRow = Prisma.SubscriptionGetPayload<{ select: typeof subscriptionSelect }>;

const toSubscriptionResponse = (subscription: SubscriptionRow): SubscriptionResponse => ({
  id: toApiId(subscription.id),
  name: subscription.name,
  billing: subscription.billing,
  sessionsPerWeek: subscription.sessionsPerWeek,
  price: subscription.price,
  createdAt: subscription.createdAt.toISOString(),
  updatedAt: subscription.updatedAt.toISOString(),
});

const subscriptionNotFound = (): AppError => new AppError("NOT_FOUND", 404, "Subscription not found");

export const listSubscriptions = async (db: Db, orgId: number): Promise<ListSubscriptionsResponse> => {
  const subscriptions = await db.subscription.findMany({
    where: { orgId },
    select: subscriptionSelect,
    orderBy: [{ sessionsPerWeek: "asc" }, { name: "asc" }, { id: "asc" }],
  });
  return { items: subscriptions.map(toSubscriptionResponse) };
};

const auditFieldsOf = (subscription: Pick<SubscriptionRow, "name" | "billing" | "sessionsPerWeek" | "price">) => ({
  name: subscription.name,
  billing: subscription.billing,
  sessionsPerWeek: subscription.sessionsPerWeek,
  price: subscription.price,
});

// A name that is already taken in the org fails with a unique constraint
// error, which the error handler answers with CONFLICT.
export const createSubscription = async (
  db: Db,
  actor: Actor,
  body: SubscriptionBody,
): Promise<SubscriptionResponse> =>
  db.$transaction(async (tx) => {
    const subscription = await tx.subscription.create({
      data: { ...body, orgId: actor.orgId },
      select: subscriptionSelect,
    });
    await recordEvent(tx, actor, {
      action: "subscription_created",
      subscriptionId: subscription.id,
      changes: initial(auditFieldsOf(body)),
    });
    return toSubscriptionResponse(subscription);
  });

// Replaces every field but billing, which cannot change: months already set
// would change what they cost. A taken name fails with CONFLICT.
export const updateSubscription = async (
  db: Db,
  actor: Actor,
  subscriptionId: string,
  body: SubscriptionBody,
): Promise<SubscriptionResponse> => {
  const id = toDbId(subscriptionId);
  if (id === undefined) {
    throw subscriptionNotFound();
  }
  return db.$transaction(async (tx) => {
    const before = await tx.subscription.findUnique({ where: { id, orgId: actor.orgId }, select: subscriptionSelect });
    if (!before) {
      throw subscriptionNotFound();
    }
    if (before.billing !== body.billing) {
      throw new AppError("VALIDATION_ERROR", 400, "A subscription cannot change between monthly and daily");
    }
    const subscription = await tx.subscription.update({ where: { id }, data: body, select: subscriptionSelect });
    const changes = diff(auditFieldsOf(before), auditFieldsOf(body));
    if (hasChanges(changes)) {
      await recordEvent(tx, actor, { action: "subscription_updated", subscriptionId: id, changes });
    }
    return toSubscriptionResponse(subscription);
  });
};

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

type SummaryRow = {
  subscriptionId: number;
  name: string;
  // What the month costs, or what was paid if that was more.
  expected: number;
  paidAmount: number | null;
  owed: number;
  // Nothing is owed any more.
  paid: boolean;
  waived: boolean;
  member: { id: number; name: string; surname: string | null };
};

const totals = (rows: readonly SummaryRow[]) => {
  const paid = rows.filter((row) => row.paid);
  return {
    members: rows.length,
    paid: paid.length,
    expected: sum(rows.map((row) => row.expected)),
    collected: sum(rows.map((row) => row.paidAmount ?? 0)),
  };
};

const dailyMemberIds = (
  rows: readonly { memberId: number; subscription: { billing: SubscriptionBilling } | null }[],
): number[] => [...new Set(rows.filter((row) => row.subscription?.billing === "daily").map((row) => row.memberId))];

// Training sessions each member attended in the month, over all their groups.
// Unlike attended days, two sessions on one day count as two.
const countAttendedSessions = async (
  db: Db,
  memberIds: readonly number[],
  month: Month,
): Promise<ReadonlyMap<number, number>> => {
  const counts = await db.attendance.groupBy({
    by: ["memberId"],
    where: { memberId: { in: [...memberIds] }, session: { date: monthRange(month) } },
    _count: { _all: true },
  });
  return new Map(counts.map((row) => [row.memberId, row._count._all]));
};

// One month's money over the members who have a subscription that month,
// at the prices and discounts copied to it. A daily subscription costs nothing
// until the member attends, so members without a day are left out. What
// is waived is only listed, not counted.
export const getSubscriptionSummary = async (
  db: Db,
  orgId: number,
  month: Month,
): Promise<SubscriptionSummaryResponse> => {
  const memberMonths = await db.memberMonth.findMany({
    where: { month: monthStart(month), subscriptionId: { not: null }, member: { orgId }, ...countedMonthWhere },
    select: {
      memberId: true,
      month: true,
      subscriptionPrice: true,
      discountPercent: true,
      paid: true,
      paidAmount: true,
      waived: true,
      waivedReason: true,
      subscription: { select: { id: true, name: true, billing: true } },
      member: { select: { id: true, name: true, surname: true } },
    },
    orderBy: [{ member: { name: "asc" } }, { member: { surname: "asc" } }, { memberId: "asc" }],
  });
  const attendedDays = await loadAttendedDays(db, dailyMemberIds(memberMonths), { from: month, to: month });
  const rows = memberMonths.flatMap((row): SummaryRow[] => {
    if (!row.subscription || row.subscriptionPrice === null) {
      return [];
    }
    const { days, amount } = monthCost(
      { billing: row.subscription.billing, price: row.subscriptionPrice, discountPercent: row.discountPercent },
      attendedDays(row),
    );
    const { paid, paidAmount, owed } = monthPayment(row, amount);
    // Nothing was paid and nothing is owed.
    if (!paidAmount && (days === 0 || row.waived)) {
      return [];
    }
    const stillOwed = row.waived ? 0 : owed;
    return [
      {
        subscriptionId: row.subscription.id,
        name: row.subscription.name,
        expected: (paidAmount ?? 0) + stillOwed,
        paidAmount,
        owed: stillOwed,
        paid: paid || row.waived,
        waived: row.waived,
        member: row.member,
      },
    ];
  });

  const unpaidRows = rows.filter((row) => !row.paid);
  const attendedSessions = await countAttendedSessions(
    db,
    unpaidRows.map((row) => row.member.id),
    month,
  );

  const all = totals(rows);
  const groups = new Map<number, { name: string; rows: SummaryRow[] }>();
  for (const row of rows) {
    const group = groups.get(row.subscriptionId) ?? { name: row.name, rows: [] };
    group.rows.push(row);
    groups.set(row.subscriptionId, group);
  }
  const bySubscription = [...groups]
    .map(([subscriptionId, group]) => ({ id: toApiId(subscriptionId), name: group.name, ...totals(group.rows) }))
    .toSorted((a, b) => a.name.localeCompare(b.name));

  return {
    month,
    ...all,
    unpaid: all.members - all.paid,
    open: all.expected - all.collected,
    bySubscription,
    unpaidMembers: unpaidRows.map(({ member, subscriptionId, name, owed, paidAmount }) => ({
      id: toApiId(member.id),
      name: member.name,
      surname: member.surname,
      subscription: { id: toApiId(subscriptionId), name },
      attendedSessions: attendedSessions.get(member.id) ?? 0,
      owed,
      paidAmount,
    })),
    // A free month counts as paid, but there is no payment to list.
    paidMembers: rows.flatMap(({ member, subscriptionId, name, paid, paidAmount, waived }) =>
      paid && !waived && paidAmount
        ? [
            {
              id: toApiId(member.id),
              name: member.name,
              surname: member.surname,
              subscription: { id: toApiId(subscriptionId), name },
              paidAmount,
            },
          ]
        : [],
    ),
    waivedMembers: memberMonths.flatMap(({ member, subscription, waived, waivedReason }) =>
      waived && subscription
        ? [
            {
              id: toApiId(member.id),
              name: member.name,
              surname: member.surname,
              subscription: { id: toApiId(subscription.id), name: subscription.name },
              reason: waivedReason,
            },
          ]
        : [],
    ),
  };
};

// Past months, from FIRST_MONTH to before the current one at the gym, that a member had a
// subscription for, did not pay in full and that was not waived. A daily month without an attended day owes
// nothing. Archived members still owe theirs.
// today is YYYY-MM-DD at the gym.
export const listOverduePayments = async (
  db: Db | Prisma.TransactionClient,
  orgId: number,
  today: string,
): Promise<OverduePaymentsResponse> => {
  const months = await db.memberMonth.findMany({
    where: {
      month: { gte: monthStart(FIRST_MONTH), lt: monthStart(monthOf(today)) },
      subscriptionId: { not: null },
      waived: false,
      member: { orgId },
      ...countedMonthWhere,
    },
    select: {
      memberId: true,
      month: true,
      subscriptionPrice: true,
      discountPercent: true,
      paid: true,
      paidAmount: true,
      subscription: { select: { id: true, name: true, billing: true } },
      member: { select: { id: true, name: true, surname: true, deletedAt: true } },
    },
    orderBy: [{ member: { name: "asc" } }, { member: { surname: "asc" } }, { memberId: "asc" }, { month: "asc" }],
  });

  const attendedDays = await loadAttendedDays(db, dailyMemberIds(months), { from: FIRST_MONTH });

  const items: OverduePaymentsResponse["items"] = [];
  for (const row of months) {
    if (!row.subscription || row.subscriptionPrice === null) {
      continue;
    }
    const { days, amount } = monthCost(
      { billing: row.subscription.billing, price: row.subscriptionPrice, discountPercent: row.discountPercent },
      attendedDays(row),
    );
    const { paid, paidAmount, owed } = monthPayment(row, amount);
    if (paid || days === 0) {
      continue;
    }
    const memberId = toApiId(row.member.id);
    let item = items.at(-1);
    if (item?.id !== memberId) {
      item = {
        id: memberId,
        name: row.member.name,
        surname: row.member.surname,
        archived: row.member.deletedAt !== null,
        months: [],
        total: 0,
      };
      items.push(item);
    }
    item.months.push({
      month: monthOf(toIsoDate(row.month)),
      subscription: { id: toApiId(row.subscription.id), name: row.subscription.name },
      days,
      amount: owed,
      paidAmount,
    });
    item.total += owed;
  }
  return { items, total: sum(items.map((item) => item.total)) };
};
