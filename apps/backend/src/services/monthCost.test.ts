import { describe, expect, it } from "vitest";
import { monthCost } from "./monthCost.js";

describe("monthCost", () => {
  it.each([
    [0, 4500],
    [20, 3600],
    [100, 0],
  ])("takes %i%% off a monthly price", (discountPercent, amount) => {
    expect(monthCost({ billing: "monthly", price: 4500, discountPercent }, 3)).toEqual({ days: null, amount });
  });

  it("rounds to a whole cent", () => {
    expect(monthCost({ billing: "monthly", price: 4599, discountPercent: 15 }, 0).amount).toBe(3909);
  });

  it("rounds a daily subscription once, over the whole month", () => {
    // Per day it would be 5.25, rounded to 5, and 15 for three days.
    expect(monthCost({ billing: "daily", price: 7, discountPercent: 25 }, 3)).toEqual({ days: 3, amount: 16 });
  });
});
