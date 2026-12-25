import { z } from "zod";
import { id } from "./common.js";

export const MAX_HOLD_COLOR_NAME_LENGTH = 40;

// #rrggbb, stored and returned in lowercase.
export const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .transform((hex) => hex.toLowerCase());

export const createHoldColorBody = z.object({
  name: z.string().trim().min(1).max(MAX_HOLD_COLOR_NAME_LENGTH),
  hex: hexColor,
});
export type CreateHoldColorBody = z.infer<typeof createHoldColorBody>;

// Replaces the whole hold color.
export const updateHoldColorBody = createHoldColorBody;
export type UpdateHoldColorBody = z.infer<typeof updateHoldColorBody>;

export const holdColorResponse = z.object({
  id,
  name: z.string(),
  hex: z.string().regex(/^#[0-9a-f]{6}$/),
});
export type HoldColorResponse = z.infer<typeof holdColorResponse>;

export const listHoldColorsResponse = z.object({
  items: z.array(holdColorResponse),
});
export type ListHoldColorsResponse = z.infer<typeof listHoldColorsResponse>;

export const holdColorParams = z.object({ id });
export type HoldColorParams = z.infer<typeof holdColorParams>;
