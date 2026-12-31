import { describe, expect, it } from "vitest";
import { overduePaymentsResponse, subscriptionSummaryQuery, subscriptionSummaryResponse } from "./payment.js";

describe("subscriptionSummaryQuery", () => {
  it("takes a month from December 2026 on", () => {
    expect(subscriptionSummaryQuery.parse({ month: "2026-12" })).toEqual({ month: "2026-12" });
    expect(subscriptionSummaryQuery.safeParse({ month: "2026-11" }).success).toBe(false);
  });
});

describe("subscriptionSummaryResponse", () => {
  it("allows totals above a single price's maximum", () => {
    const value = {
      month: "2026-12",
      members: 2,
      paid: 1,
      unpaid: 1,
      expected: 200_000_000,
      collected: 100_000_000,
      open: 100_000_000,
      bySubscription: [{ id: "1", name: "Kids 2x", members: 2, paid: 1, expected: 200_000_000, collected: 100_000_000 }],
      waivedMembers: [],
      paidMembers: [
        { id: "5", name: "Nora", surname: null, subscription: { id: "1", name: "Kids 2x" }, paidAmount: 100_000_000 },
      ],
      unpaidMembers: [
        { id: "4", name: "Leo", surname: "Perić", subscription: { id: "1", name: "Kids 2x" }, attendedSessions: 3, owed: 4500, paidAmount: null },
      ],
    };
    expect(subscriptionSummaryResponse.parse(value)).toEqual(value);
  });
});

describe("overduePaymentsResponse", () => {
  it("lists members with their unpaid months", () => {
    const value = {
      items: [
        {
          id: "4",
          name: "Leo",
          surname: "Perić",
          archived: false,
          months: [{ month: "2026-12", subscription: { id: "1", name: "Kids 1x" }, days: null, amount: 3000, paidAmount: null }],
          total: 3000,
        },
      ],
      total: 3000,
    };
    expect(overduePaymentsResponse.parse(value)).toEqual(value);
  });
});
