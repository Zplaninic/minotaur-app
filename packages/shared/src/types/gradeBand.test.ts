import { describe, expect, it } from "vitest";
import { bandsOverlap, createGradeBandBody, gradeBandFor } from "./gradeBand.js";

const red = { name: "Red", hex: "#e53935", gradeFrom: "3", gradeTo: "4+" } as const;
const blue = { name: "Blue", hex: "#1e88e5", gradeFrom: "6a", gradeTo: "6b" } as const;

describe("createGradeBandBody", () => {
  it("stores the color in lowercase", () => {
    expect(createGradeBandBody.parse({ ...red, hex: "#E53935" }).hex).toBe("#e53935");
  });

  it("rejects a color that is not #rrggbb", () => {
    expect(createGradeBandBody.safeParse({ ...red, hex: "red" }).success).toBe(false);
  });

  it("accepts a single grade and rejects a range that ends below its start", () => {
    expect(createGradeBandBody.safeParse({ ...red, gradeFrom: "5a", gradeTo: "5a" }).success).toBe(true);
    const result = createGradeBandBody.safeParse({ ...red, gradeFrom: "6a", gradeTo: "5c" });
    expect(result.error?.issues[0]?.path).toEqual(["gradeTo"]);
  });
});

describe("gradeBandFor", () => {
  it("finds the band that includes the grade at either end", () => {
    expect(gradeBandFor([red, blue], "3")).toBe(red);
    expect(gradeBandFor([red, blue], "6b")).toBe(blue);
  });

  it("is null for a grade no band covers", () => {
    expect(gradeBandFor([red, blue], "5b")).toBeNull();
  });
});

describe("bandsOverlap", () => {
  it("is true when the ranges share a grade, false otherwise", () => {
    expect(bandsOverlap(blue, { gradeFrom: "6b", gradeTo: "6c" })).toBe(true);
    expect(bandsOverlap(blue, { gradeFrom: "6b+", gradeTo: "6c" })).toBe(false);
    expect(bandsOverlap(red, blue)).toBe(false);
  });
});
