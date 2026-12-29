import { z } from "zod";
import { month } from "./attendance.js";
import { id } from "./common.js";
import { totalCents } from "./subscription.js";

const count = z.number().int().min(0);

export const subscriptionSummaryQuery = z.object({ month });
export type SubscriptionSummaryQuery = z.infer<typeof subscriptionSummaryQuery>;

// One month's money, over the members who have a subscription that month.
// Members on a daily subscription count once they attended a day. expected
// sums what the month costs them, collected only the paid ones.
export const subscriptionSummaryResponse = z.object({
  month,
  members: count,
  paid: count,
  unpaid: count,
  expected: totalCents,
  collected: totalCents,
  open: totalCents,
  bySubscription: z.array(
    z.object({
      id,
      name: z.string(),
      members: count,
      paid: count,
      expected: totalCents,
      collected: totalCents,
    }),
  ),
  // The members counted in unpaid, by name.
  unpaidMembers: z.array(
    z.object({
      id,
      name: z.string(),
      surname: z.string().nullable(),
      subscription: z.object({ id, name: z.string() }),
      // Training sessions attended that month, over all groups.
      attendedSessions: count,
    }),
  ),
});
export type SubscriptionSummaryResponse = z.infer<typeof subscriptionSummaryResponse>;

// A past month a member had a subscription for and did not pay.
export const overdueMonth = z.object({
  month,
  subscription: z.object({ id, name: z.string() }),
  // Daily: the days attended. null for monthly.
  days: count.nullable(),
  // What the month costs.
  amount: totalCents,
});
export type OverdueMonth = z.infer<typeof overdueMonth>;

// Members by surname, each with their unpaid months, oldest first.
export const overduePaymentsResponse = z.object({
  items: z.array(
    z.object({
      id,
      name: z.string(),
      surname: z.string().nullable(),
      months: z.array(overdueMonth),
      total: totalCents,
    }),
  ),
  total: totalCents,
});
export type OverduePaymentsResponse = z.infer<typeof overduePaymentsResponse>;
