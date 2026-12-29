import { z } from "zod";
import { id } from "./common.js";
import { discountPercent } from "./subscription.js";

export const MAX_DISCOUNT_NAME_LENGTH = 200;

// A discount the club offers, e.g. "Family, 2 members" with 10 percent. Used
// for both create and update: an edit replaces every field, and a new percent
// also changes its members' current month, paid or not, and later months.
export const discountBody = z.object({
  name: z.string().trim().min(1).max(MAX_DISCOUNT_NAME_LENGTH),
  percent: discountPercent.min(1),
});
export type DiscountBody = z.infer<typeof discountBody>;

export const discountParams = z.object({ id });
export type DiscountParams = z.infer<typeof discountParams>;

export const discountResponse = z.object({
  id,
  name: z.string(),
  percent: discountPercent,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type DiscountResponse = z.infer<typeof discountResponse>;

export const listDiscountsResponse = z.object({ items: z.array(discountResponse) });
export type ListDiscountsResponse = z.infer<typeof listDiscountsResponse>;
