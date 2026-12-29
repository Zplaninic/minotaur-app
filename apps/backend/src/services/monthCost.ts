import type { Month, SubscriptionBilling } from "@repo/shared";
import type { Db } from "../db/client.js";
import { monthOf, monthRange, monthStart, toIsoDate } from "./dates.js";

type MonthKey = { memberId: number; month: Date };

const keyOf = (memberId: number, date: Date): string => `${memberId}:${monthOf(toIsoDate(date))}`;

export type AttendedDays = (row: MonthKey) => number;

// Counts the days members attended, by month, over all their groups. Two
// sessions on one day are one day. Without an end, from the first month on.
export const loadAttendedDays = async (
  db: Db,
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
