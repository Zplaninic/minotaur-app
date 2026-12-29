import { discountBody, type DiscountBody, type DiscountResponse } from "../types/discount.js";

// Form state for the add and edit discount forms, as typed.
export type DiscountDraft = { name: string; percent: string };

// Apps turn these codes into their own messages.
export type DiscountFieldError = "name" | "percent";

export type DiscountFieldErrors = Partial<Record<keyof DiscountDraft, DiscountFieldError>>;

export type DiscountDraftValidation =
  | { ok: true; body: DiscountBody }
  | { ok: false; errors: DiscountFieldErrors };

export const emptyDiscountDraft: DiscountDraft = { name: "", percent: "" };

export const discountToDraft = (discount: DiscountResponse): DiscountDraft => ({
  name: discount.name,
  percent: String(discount.percent),
});

export const validateDiscountDraft = (draft: DiscountDraft): DiscountDraftValidation => {
  const percent = draft.percent.trim();
  const result = discountBody.safeParse({
    name: draft.name,
    // Digits only: Number() would also take "1e1" and "0x10".
    percent: /^\d+$/.test(percent) ? Number(percent) : undefined,
  });
  if (result.success) {
    return { ok: true, body: result.data };
  }
  const invalid = new Set(result.error.issues.map((issue) => issue.path[0]));
  return {
    ok: false,
    errors: {
      ...(invalid.has("name") ? { name: "name" } : {}),
      ...(invalid.has("percent") ? { percent: "percent" } : {}),
    },
  };
};
