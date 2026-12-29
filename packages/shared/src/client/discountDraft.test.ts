import { describe, expect, it } from "vitest";
import { MAX_DISCOUNT_NAME_LENGTH } from "../types/discount.js";
import { emptyDiscountDraft, validateDiscountDraft } from "./discountDraft.js";

describe("validateDiscountDraft", () => {
  it("accepts a name with a percent", () => {
    expect(validateDiscountDraft({ name: " Family, 2 members ", percent: " 10 " })).toEqual({
      ok: true,
      body: { name: "Family, 2 members", percent: 10 },
    });
  });

  it("needs both fields", () => {
    expect(validateDiscountDraft(emptyDiscountDraft)).toEqual({ ok: false, errors: { name: "name", percent: "percent" } });
  });

  it.each(["0", "101", "-5", "12.5", "1e1", "abc"])("rejects %s as a percent", (percent) => {
    expect(validateDiscountDraft({ name: "Family", percent })).toEqual({ ok: false, errors: { percent: "percent" } });
  });

  it("rejects a name that is too long", () => {
    const name = "a".repeat(MAX_DISCOUNT_NAME_LENGTH + 1);
    expect(validateDiscountDraft({ name, percent: "10" })).toEqual({ ok: false, errors: { name: "name" } });
  });
});
