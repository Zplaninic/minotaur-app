import type { Month, SubscriptionBilling } from "@repo/shared";
import type { Db } from "../db/client.js";
import type { Prisma } from "../generated/prisma/client.js";
import { monthOf, monthRange, monthStart, toIsoDate } from "./dates.js";

// The months that count for a member: on a group's roster, or already paid. A
// month's row outlives its rosters, because it carries the subscription over
// to later months, and an import creates it before the member joins a group.
export const countedMonthWhere = {
  OR: [{ paid: true }, { rosters: { some: {} } }],
} satisfies Prisma.MemberMonthWhereInput;

type DbClient = Db | Prisma.TransactionClient;

type MonthKey = { memberId: number; month: Date };

const keyOf = (memberId: number, date: Date): string => `${memberId}:${monthOf(toIsoDate(date))}`;

export type AttendedDays = (row: MonthKey) => number;

// Counts the days members attended, by month, over all their groups. Two
// sessions on one day are one day. Without an end, from the first month on.
export const loadAttendedDays = async (
  db: DbClient,
  memberIds: readonly number[],
  months: { from: Month; to?: Month },
): Promise<AttendedDays> => {
  if (memberIds.length === 0) {
    return () => 0;
  }
  const ticks = await db.attendance.findMany({
    where: {
      memberId: { in: [...memberIds] },
      session: { date: { gte: monthStart(months.from), ...(months.to ? { lt: monthRange(months.to).lt } : {}) } },
    },
    select: { memberId: true, session: { select: { date: true } } },
  });
  const days = new Map<string, Set<string>>();
  for (const { memberId, session } of ticks) {
    const key = keyOf(memberId, session.date);
    days.set(key, (days.get(key) ?? new Set()).add(toIsoDate(session.date)));
  }
  return (row) => days.get(keyOf(row.memberId, row.month))?.size ?? 0;
};

// What a month costs a member, at the price and discount copied to it. The
// discount comes off the whole month, so it is rounded to a cent only once.
export const monthCost = (
  { billing, price, discountPercent }: { billing: SubscriptionBilling; price: number; discountPercent: number },
  attendedDays: number,
): { days: number | null; amount: number } => {
  const days = billing === "daily" ? attendedDays : null;
  return { days, amount: Math.round((price * (days ?? 1) * (100 - discountPercent)) / 100) };
};

// What was paid of a month that costs this amount, and what is still owed. The
// amount paid was fixed when it was paid, so the month can come to cost more,
// and then it is not paid in full.
export const monthPayment = (
  row: { paid: boolean; paidAmount: number | null },
  amount: number,
): { paid: boolean; paidAmount: number | null; owed: number } => {
  const paidAmount = row.paid ? (row.paidAmount ?? amount) : null;
  const owed = Math.max(0, amount - (paidAmount ?? 0));
  return { paid: row.paid && owed === 0, paidAmount, owed };
};

// The payment as the viewer may know it. To those who may not see payments, a
// waived month looks like any other paid one.
export const visiblePayment = (
  row: { paid: boolean; paidAmount: number | null; waived: boolean },
  amount: number,
  maySeePayments: boolean,
): { paid: boolean; paidAmount: number | null; waived: boolean | null } => {
  if (row.waived && !maySeePayments) {
    return { paid: true, paidAmount: amount, waived: null };
  }
  const { paid, paidAmount } = monthPayment(row, amount);
  return { paid, paidAmount, waived: maySeePayments ? row.waived : null };
};
