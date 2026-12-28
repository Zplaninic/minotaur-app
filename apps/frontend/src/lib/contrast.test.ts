import { describe, expect, it } from "vitest";
import { prefersDarkText } from "./contrast";

describe("prefersDarkText", () => {
  it("picks dark text on light colors and light text on dark ones", () => {
    expect(prefersDarkText("#ffd400")).toBe(true);
    expect(prefersDarkText("#ffffff")).toBe(true);
    expect(prefersDarkText("#1f3fbf")).toBe(false);
    expect(prefersDarkText("#000000")).toBe(false);
  });

  it("picks the clearer text on the colors in between", () => {
    expect(prefersDarkText("#e53935")).toBe(false);
    expect(prefersDarkText("#1e88e5")).toBe(false);
    expect(prefersDarkText("#43a047")).toBe(true);
  });
});
