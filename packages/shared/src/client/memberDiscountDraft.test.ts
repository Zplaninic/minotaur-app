import { describe, expect, it } from "vitest";
import { MAX_DISCOUNT_DESCRIPTION_LENGTH, setMemberDiscountBody } from "../types/member.js";
import { memberDiscountToDraft, validateMemberDiscountDraft } from "./memberDiscountDraft.js";

describe("validateMemberDiscountDraft", () => {
  it("accepts a percent with a description", () => {
    expect(validateMemberDiscountDraft({ percent: " 20 ", description: " Second child " })).toEqual({
      ok: true,
      body: { discountPercent: 20, discountDescription: "Second child" },
    });
  });

  it("reads blank fields as no discount", () => {
    expect(validateMemberDiscountDraft({ percent: "", description: " " })).toEqual({
      ok: true,
      body: { discountPercent: 0, discountDescription: null },
    });
  });

  it.each(["101", "-5", "12.5", "1e1", "abc"])("rejects %s as a percent", (percent) => {
    expect(validateMemberDiscountDraft({ percent, description: "" })).toEqual({ ok: false, errors: { percent: "percent" } });
  });

  it("needs a percent for a description", () => {
    expect(validateMemberDiscountDraft({ percent: "", description: "Second child" })).toEqual({
      ok: false,
      errors: { percent: "percentMissing" },
    });
  });

  it("rejects a description that is too long", () => {
    const description = "a".repeat(MAX_DISCOUNT_DESCRIPTION_LENGTH + 1);
    expect(validateMemberDiscountDraft({ percent: "10", description })).toEqual({
      ok: false,
      errors: { description: "descriptionTooLong" },
    });
  });
});

describe("memberDiscountToDraft", () => {
  it("leaves the percent blank without a discount", () => {
    expect(memberDiscountToDraft({ discountPercent: 0, discountDescription: null })).toEqual({ percent: "", description: "" });
  });
});

describe("setMemberDiscountBody", () => {
  it("refuses a description without a discount", () => {
    expect(setMemberDiscountBody.safeParse({ discountPercent: 0, discountDescription: "Second child" }).success).toBe(false);
  });
});
