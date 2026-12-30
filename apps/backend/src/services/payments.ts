import type { Month } from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { diff, hasChanges, type Actor } from "./audit.js";
import { monthStart } from "./dates.js";
import type { MonthMemberTarget } from "./groupRoster.js";
import { requireDbId } from "./ids.js";
import { payableSelect, recordMonthEvent, requireMemberMonth, type PayableMonth } from "./memberMonths.js";
import { countedMonthWhere, loadAttendedDays, monthCost, monthPayment } from "./monthCost.js";

type DbClient = Db | Prisma.TransactionClient;

// What the month costs the member now; null without a subscription.
const costOf = async (
  db: DbClient,
  { memberId, month }: { memberId: number; month: Month },
  row: PayableMonth,
): Promise<number | null> => {
  if (!row.subscription || row.subscriptionPrice === null) {
    return null;
  }
  const { billing } = row.subscription;
  const attendedDays = await loadAttendedDays(db, billing === "daily" ? [memberId] : [], { from: month, to: month });
  return monthCost(
    { billing, price: row.subscriptionPrice, discountPercent: row.discountPercent },
    attendedDays({ memberId, month: monthStart(month) }),
  ).amount;
};

// Saves whether the month is paid and records the change. Paid fixes the amount
// at what the month costs now, which also settles a month paid in part; one
// already paid in full keeps its amount. Money received ends a waiver.
// Unticking a waived month changes nothing: trainers see it as paid, and only
// admins undo a waiver.
const savePaid = async (
  tx: Prisma.TransactionClient,
  actor: Actor,
  target: { groupId?: number; memberId: number; month: Month },
  before: PayableMonth,
  paid: boolean,
): Promise<void> => {
  if (!paid && before.waived) {
    return;
  }
  const key = { memberId: target.memberId, month: monthStart(target.month) };
  const from = { paid: before.paid, paidAmount: before.paidAmount, waived: before.waived };
  let to = { paid: false, paidAmount: null as number | null, waived: false };
  if (paid) {
    const amount = await costOf(tx, target, before);
    if (amount === null) {
      throw new AppError("VALIDATION_ERROR", 400, "Only a month with a subscription can be paid");
    }
    const payment = monthPayment(before, amount);
    to = { paid: true, paidAmount: payment.paid ? payment.paidAmount : amount, waived: false };
  }
  // One statement, so a month whose subscription changed meanwhile is not paid at the old price.
  const { count } = await tx.memberMonth.updateMany({
    where: paid ? { ...key, subscriptionId: before.subscriptionId, subscriptionPrice: before.subscriptionPrice } : key,
    data: { ...to, waivedReason: null },
  });
  if (count === 0) {
    throw new AppError("CONFLICT", 409, "The month changed meanwhile");
  }
  const changes = diff(from, to);
  if (hasChanges(changes)) {
    await recordMonthEvent(tx, actor, "month_paid_set", target, before.subscriptionId, changes);
  }
};

// Marks whether a member paid for the month, in all their groups.
export const setMonthPaid = async (db: Db, actor: Actor, target: MonthMemberTarget, paid: boolean): Promise<void> => {
  const groupDbId = requireDbId(target.groupId, "Group not found");
  const memberDbId = requireDbId(target.memberId, "Member not found");
  await db.$transaction(async (tx) => {
    const before = await requireMemberMonth(tx, actor.orgId, groupDbId, target.month, memberDbId);
    await savePaid(tx, actor, { groupId: groupDbId, memberId: memberDbId, month: target.month }, before, paid);
  });
};

// A month that counts for the member, whether or not they or their groups are archived.
const requireCountedMonth = async (db: DbClient, orgId: number, memberId: number, month: Month) => {
  const row = await db.memberMonth.findFirst({
    where: { memberId, month: monthStart(month), member: { orgId }, ...countedMonthWhere },
    select: payableSelect,
  });
  if (!row) {
    throw new AppError("NOT_FOUND", 404, "Month not found");
  }
  return row;
};

// The same without a group's sheet, for debts whose group or member is archived.
export const setMemberMonthPaid = async (
  db: Db,
  actor: Actor,
  target: { memberId: string; month: Month },
  paid: boolean,
): Promise<void> => {
  const memberId = requireDbId(target.memberId, "Member not found");
  await db.$transaction(async (tx) => {
    const before = await requireCountedMonth(tx, actor.orgId, memberId, target.month);
    await savePaid(tx, actor, { memberId, month: target.month }, before, paid);
  });
};

// Waives what is not paid of a month that has a subscription, so it is neither
// owed nor collected, or makes it owed again. The subscription stays, so later
// months carry it over. The reason is free text about a member, so the log
// leaves it out.
export const setMemberMonthWaived = async (
  db: Db,
  actor: Actor,
  target: { memberId: string; month: Month },
  { waived, reason }: { waived: boolean; reason: string | null },
): Promise<void> => {
  const memberId = requireDbId(target.memberId, "Member not found");
  await db.$transaction(async (tx) => {
    const before = await requireCountedMonth(tx, actor.orgId, memberId, target.month);
    const amount = await costOf(tx, { memberId, month: target.month }, before);
    if (waived && amount === null) {
      throw new AppError("VALIDATION_ERROR", 400, "Only a month with a subscription can be waived");
    }
    if (waived && monthPayment(before, amount ?? 0).paid) {
      throw new AppError("CONFLICT", 409, "The month is already paid");
    }
    const key = { memberId, month: monthStart(target.month) };
    // One statement, so a month paid or cleared meanwhile is not waived.
    const { count } = await tx.memberMonth.updateMany({
      where: waived ? { ...key, paid: before.paid, subscriptionId: { not: null } } : key,
      data: { waived, waivedReason: waived ? reason : null },
    });
    if (count === 0) {
      throw new AppError("CONFLICT", 409, "The month is already paid");
    }
    if (before.waived !== waived) {
      await recordMonthEvent(tx, actor, "month_waived_set", { memberId, month: target.month }, before.subscriptionId, {
        waived: { from: before.waived, to: waived },
      });
    }
  });
};
