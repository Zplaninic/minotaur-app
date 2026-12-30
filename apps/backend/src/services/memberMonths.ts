import type { Month, MonthMemberSubscription, SubscriptionBilling } from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { recordEvent, type Actor, type StoredChanges } from "./audit.js";
import { monthStart } from "./dates.js";
import { requireGroup, requireOnRoster, type MonthMemberTarget } from "./groupRoster.js";
import { requireDbId, toApiId } from "./ids.js";
import { monthCost } from "./monthCost.js";

// A member's month: one row for all their groups, with its subscription,
// payment and comment. Payments are changed in payments.ts.

type DbClient = Db | Prisma.TransactionClient;

const subscriptionNotFound = (): AppError => new AppError("NOT_FOUND", 404, "Subscription not found");

type MonthSubscriptionRow = {
  subscriptionPrice: number | null;
  subscriptionSessionsPerWeek: number | null;
  discountPercent: number;
  subscription: { id: number; name: string; billing: SubscriptionBilling } | null;
};

// Discounts and waived months are for viewers who may see payments; left out
// unless asked for.
export type DiscountOptions = { withDiscounts?: boolean };

export const toMonthMemberSubscription = (
  row: MonthSubscriptionRow,
  attendedDays: number,
  { withDiscounts = false }: DiscountOptions = {},
): MonthMemberSubscription | null =>
  row.subscription && row.subscriptionPrice !== null
    ? {
        id: toApiId(row.subscription.id),
        name: row.subscription.name,
        billing: row.subscription.billing,
        sessionsPerWeek: row.subscriptionSessionsPerWeek,
        price: row.subscriptionPrice,
        discountPercent: withDiscounts ? row.discountPercent : null,
        ...monthCost(
          { billing: row.subscription.billing, price: row.subscriptionPrice, discountPercent: row.discountPercent },
          attendedDays,
        ),
      }
    : null;

// The subscription columns of a member's month: a subscription with its
// current price and sessions copied in, or all three cleared.
type MonthSubscriptionFields = {
  subscriptionId: number | null;
  subscriptionPrice: number | null;
  subscriptionSessionsPerWeek: number | null;
};

const noSubscription: MonthSubscriptionFields = {
  subscriptionId: null,
  subscriptionPrice: null,
  subscriptionSessionsPerWeek: null,
};

export const subscriptionFields = (subscription: {
  id: number;
  price: number;
  sessionsPerWeek: number | null;
}): MonthSubscriptionFields => ({
  subscriptionId: subscription.id,
  subscriptionPrice: subscription.price,
  subscriptionSessionsPerWeek: subscription.sessionsPerWeek,
});

// Call before members join a month's roster: gives each member who has no
// row for the month yet the subscription of their latest earlier month, in
// any group, at its current price and sessions, and the member's current
// discount. Every month starts unpaid.
export const ensureMemberMonths = async (
  db: DbClient,
  month: Month,
  memberIds: readonly number[],
): Promise<void> => {
  const existing = await db.memberMonth.findMany({
    where: { memberId: { in: [...memberIds] }, month: monthStart(month) },
    select: { memberId: true },
  });
  const have = new Set(existing.map((row) => row.memberId));
  const missing = memberIds.filter((memberId) => !have.has(memberId));
  if (missing.length === 0) {
    return;
  }

  const earlier = await db.memberMonth.findMany({
    where: { memberId: { in: missing }, month: { lt: monthStart(month) } },
    select: { memberId: true, subscription: { select: { id: true, price: true, sessionsPerWeek: true } } },
    orderBy: { month: "desc" },
  });
  const carried = new Map<number, MonthSubscriptionFields>();
  for (const row of earlier) {
    if (!carried.has(row.memberId)) {
      carried.set(row.memberId, row.subscription ? subscriptionFields(row.subscription) : noSubscription);
    }
  }
  const members = await db.member.findMany({
    where: { id: { in: missing } },
    select: { id: true, discount: { select: { percent: true } } },
  });
  const discounts = new Map(members.map((member) => [member.id, member.discount?.percent ?? 0]));
  await db.memberMonth.createMany({
    data: missing.map((memberId) => ({
      memberId,
      month: monthStart(month),
      ...(carried.get(memberId) ?? noSubscription),
      discountPercent: discounts.get(memberId) ?? 0,
    })),
    skipDuplicates: true,
  });
};

// What marking a month paid or waived needs to know of it.
export const payableSelect = {
  subscriptionId: true,
  subscriptionPrice: true,
  discountPercent: true,
  paid: true,
  paidAmount: true,
  waived: true,
  subscription: { select: { billing: true } },
} satisfies Prisma.MemberMonthSelect;

export type PayableMonth = Prisma.MemberMonthGetPayload<{ select: typeof payableSelect }>;

// The subscription and payment are the member's for the whole month, but
// they are changed from a group's sheet, so the member must be on its roster.
const requireGroupRoster = async (
  db: DbClient,
  orgId: number,
  groupId: number,
  month: Month,
  memberId: number,
): Promise<void> => {
  await requireGroup(db, orgId, groupId);
  await requireOnRoster(db, orgId, groupId, month, memberId);
};

// The month's row of a member on the group's roster, as it is before a change.
export const requireMemberMonth = async (db: DbClient, orgId: number, groupId: number, month: Month, memberId: number) => {
  await requireGroupRoster(db, orgId, groupId, month, memberId);
  return db.memberMonth.findUniqueOrThrow({
    where: { memberId_month: { memberId, month: monthStart(month) } },
    select: { ...payableSelect, comment: true },
  });
};

export const recordMonthEvent = (
  db: DbClient,
  actor: Actor,
  action: "month_subscription_set" | "month_paid_set" | "month_waived_set" | "month_comment_set",
  target: { groupId?: number; memberId: number; month: Month },
  subscriptionId: number | null,
  changes: StoredChanges,
): Promise<void> => recordEvent(db, actor, { action, ...target, subscriptionId, changes });

// Sets a member's subscription for one month, in all their groups, copying its
// current price and sessions. null clears it, which a paid or waived month refuses.
export const setMonthSubscription = async (
  db: Db,
  actor: Actor,
  target: MonthMemberTarget,
  subscriptionId: string | null,
): Promise<void> => {
  const groupDbId = requireDbId(target.groupId, "Group not found");
  const memberDbId = requireDbId(target.memberId, "Member not found");
  const subscriptionDbId = subscriptionId === null ? null : requireDbId(subscriptionId, "Subscription not found");
  const eventTarget = { groupId: groupDbId, memberId: memberDbId, month: target.month };

  await db.$transaction(async (tx) => {
    const before = await requireMemberMonth(tx, actor.orgId, groupDbId, target.month, memberDbId);
    const key = { memberId: memberDbId, month: monthStart(target.month) };

    if (subscriptionDbId === null) {
      // One statement, so a month marked paid or waived meanwhile is not cleared.
      const { count } = await tx.memberMonth.updateMany({
        where: { ...key, paid: false, waived: false },
        data: noSubscription,
      });
      if (count === 0) {
        throw new AppError("CONFLICT", 409, "A paid month keeps its subscription");
      }
    } else {
      const subscription = await tx.subscription.findUnique({
        where: { id: subscriptionDbId, orgId: actor.orgId },
        select: { id: true, price: true, sessionsPerWeek: true },
      });
      if (!subscription) {
        throw subscriptionNotFound();
      }
      await tx.memberMonth.update({ where: { memberId_month: key }, data: subscriptionFields(subscription) });
    }

    if (before.subscriptionId !== subscriptionDbId) {
      await recordMonthEvent(tx, actor, "month_subscription_set", eventTarget, subscriptionDbId, {
        subscription: { from: before.subscriptionId, to: subscriptionDbId },
      });
    }
  });
};

// Sets or clears (null) the member's comment for the month, in all their groups.
// The comment is free text about a member, so the log only marks that it changed.
export const setMonthComment = async (
  db: Db,
  actor: Actor,
  target: MonthMemberTarget,
  comment: string | null,
): Promise<void> => {
  const groupDbId = requireDbId(target.groupId, "Group not found");
  const memberDbId = requireDbId(target.memberId, "Member not found");
  await db.$transaction(async (tx) => {
    const before = await requireMemberMonth(tx, actor.orgId, groupDbId, target.month, memberDbId);
    await tx.memberMonth.update({
      where: { memberId_month: { memberId: memberDbId, month: monthStart(target.month) } },
      data: { comment },
    });
    if (before.comment !== comment) {
      const eventTarget = { groupId: groupDbId, memberId: memberDbId, month: target.month };
      await recordMonthEvent(tx, actor, "month_comment_set", eventTarget, null, { comment: { changed: true } });
    }
  });
};
