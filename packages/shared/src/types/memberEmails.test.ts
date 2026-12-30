import { describe, expect, it } from "vitest";
import { memberEmailsQuery } from "./memberEmails.js";

const accepts = (query: unknown) => memberEmailsQuery.safeParse(query).success;

describe("memberEmailsQuery", () => {
  it("needs a month, except for unpaid past months", () => {
    expect(accepts({ payment: "all", month: "2026-12" })).toBe(true);
    expect(accepts({ payment: "unpaid", month: "2026-12", groupId: "3" })).toBe(true);
    expect(accepts({ payment: "overdue", groupId: "3" })).toBe(true);
    expect(accepts({ payment: "all" })).toBe(false);
    expect(accepts({ payment: "unpaid" })).toBe(false);
  });

  it("refuses a month with unpaid past months, and an unknown payment filter", () => {
    expect(accepts({ payment: "overdue", month: "2026-12" })).toBe(false);
    expect(accepts({ payment: "paid", month: "2026-12" })).toBe(false);
  });
});
