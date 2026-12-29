import { z } from "zod";
import { id } from "./common.js";

export const MAX_SUBSCRIPTION_NAME_LENGTH = 100;
export const MIN_SESSIONS_PER_WEEK = 1;
export const MAX_SESSIONS_PER_WEEK = 7;
// 999 999,99 €: six digits of euros, which the form input also allows.
export const MAX_PRICE_CENTS = 99_999_999;

// Euro cents, so prices are whole numbers and never lose a cent to rounding.
export const priceCents = z.number().int().min(0).max(MAX_PRICE_CENTS);

// What a month costs in euro cents, or a sum of months. Unlike a single price
// it has no upper limit.
export const totalCents = z.number().int().min(0);

// Whole percent off what a month costs. 0 means no discount.
export const discountPercent = z.number().int().min(0).max(100);

export const sessionsPerWeek = z.number().int().min(MIN_SESSIONS_PER_WEEK).max(MAX_SESSIONS_PER_WEEK);

// Mirrored by the Postgres enum subscription_billing. Monthly: price is for the
// month. Daily: price is for each day the member attends.
export const subscriptionBilling = z.enum(["monthly", "daily"]);
export type SubscriptionBilling = z.infer<typeof subscriptionBilling>;

const subscriptionName = z.string().trim().min(1).max(MAX_SUBSCRIPTION_NAME_LENGTH);

// Used for both create and update: an edit replaces every field, but billing
// cannot change. Only monthly subscriptions have a number of sessions per week.
export const subscriptionBody = z.discriminatedUnion("billing", [
  z.object({ billing: z.literal("monthly"), name: subscriptionName, sessionsPerWeek, price: priceCents }),
  z.object({ billing: z.literal("daily"), name: subscriptionName, sessionsPerWeek: z.null(), price: priceCents }),
]);
export type SubscriptionBody = z.infer<typeof subscriptionBody>;

export const subscriptionParams = z.object({ id });
export type SubscriptionParams = z.infer<typeof subscriptionParams>;

export const subscriptionResponse = z.object({
  id,
  name: z.string(),
  billing: subscriptionBilling,
  // null for daily subscriptions.
  sessionsPerWeek: sessionsPerWeek.nullable(),
  price: priceCents,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type SubscriptionResponse = z.infer<typeof subscriptionResponse>;

export const listSubscriptionsResponse = z.object({
  items: z.array(subscriptionResponse),
});
export type ListSubscriptionsResponse = z.infer<typeof listSubscriptionsResponse>;
