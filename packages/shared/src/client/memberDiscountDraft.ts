import {
  setMemberDiscountBody,
  type MemberDiscountResponse,
  type SetMemberDiscountBody,
} from "../types/member.js";

// Form state as typed. A blank percent means no discount.
export type MemberDiscountDraft = { percent: string; description: string };

// Apps turn these codes into their own messages.
export type MemberDiscountFieldError = "percent" | "percentMissing" | "descriptionTooLong";

export type MemberDiscountFieldErrors = {
  percent?: MemberDiscountFieldError;
  description?: MemberDiscountFieldError;
};

export type MemberDiscountDraftValidation =
  | { ok: true; body: SetMemberDiscountBody }
  | { ok: false; errors: MemberDiscountFieldErrors };

export const memberDiscountToDraft = (discount: MemberDiscountResponse): MemberDiscountDraft => ({
  percent: discount.discountPercent === 0 ? "" : String(discount.discountPercent),
  description: discount.discountDescription ?? "",
});

export const validateMemberDiscountDraft = (draft: MemberDiscountDraft): MemberDiscountDraftValidation => {
  const percent = draft.percent.trim();
  const errors: MemberDiscountFieldErrors = {};
  // Digits only: Number() would also take "1e1" and "0x10".
  const discountPercent = percent === "" ? 0 : /^\d+$/.test(percent) ? Number(percent) : Number.NaN;
  const { shape } = setMemberDiscountBody;
  if (!shape.discountPercent.safeParse(discountPercent).success) {
    errors.percent = "percent";
  } else if (discountPercent === 0 && draft.description.trim() !== "") {
    errors.percent = "percentMissing";
  }
  if (!shape.discountDescription.safeParse(draft.description).success) {
    errors.description = "descriptionTooLong";
  }
  if (errors.percent || errors.description) {
    return { ok: false, errors };
  }
  return { ok: true, body: setMemberDiscountBody.parse({ discountPercent, discountDescription: draft.description }) };
};
