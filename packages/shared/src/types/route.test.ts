import { describe, expect, it } from "vitest";
import { createHoldColorBody } from "./holdColor.js";
import { createRouteBody, FRENCH_GRADES, gradesBetween, routeHold } from "./route.js";

const route = { grade: "6a+", setterId: "2", setOn: "2026-12-20" };

describe("FRENCH_GRADES", () => {
  it("runs from 3 to 7b with plus grades in between", () => {
    expect(FRENCH_GRADES.slice(0, 5)).toEqual(["3", "3+", "4", "4+", "5a"]);
    expect(FRENCH_GRADES.at(-1)).toBe("7b");
    expect(FRENCH_GRADES.slice(4, 9)).toEqual(["5a", "5b", "5c", "6a", "6a+"]);
  });
});

describe("gradesBetween", () => {
  it("includes both ends", () => {
    expect(gradesBetween("6a", "6b")).toEqual(["6a", "6a+", "6b"]);
  });

  it("leaves a missing end open", () => {
    expect(gradesBetween("7a+")).toEqual(["7a+", "7b"]);
    expect(gradesBetween(undefined, "3+")).toEqual(["3", "3+"]);
  });
});

describe("createRouteBody", () => {
  it("turns a blank name into no name", () => {
    expect(createRouteBody.parse({ ...route, name: "  " }).name).toBeNull();
  });

  it("defaults to no name and no hold color", () => {
    expect(createRouteBody.parse(route)).toMatchObject({ name: null, holdColorId: null });
  });

  it.each([
    ["a grade not on the French scale", { grade: "V5" }],
    ["a set date that is not a date", { setOn: "yesterday" }],
    ["no setter", { setterId: "" }],
  ])("rejects %s", (_label, override) => {
    expect(createRouteBody.safeParse({ ...route, ...override }).success).toBe(false);
  });
});

describe("routeHold", () => {
  it("accepts an ellipse inside the photo", () => {
    expect(routeHold.safeParse({ role: "start", cx: 0.5, cy: 0.25, rx: 0.03, ry: 0.02 }).success).toBe(true);
  });

  it.each([
    ["a center outside the photo", { cx: 1.2 }],
    ["a zero radius", { rx: 0 }],
    ["an unknown role", { role: "knee" }],
  ])("rejects %s", (_label, override) => {
    expect(routeHold.safeParse({ role: "hand", cx: 0.5, cy: 0.5, rx: 0.02, ry: 0.02, ...override }).success).toBe(false);
  });
});

describe("createHoldColorBody", () => {
  it("stores the color in lowercase", () => {
    expect(createHoldColorBody.parse({ name: "Yellow", hex: "#FFD400" }).hex).toBe("#ffd400");
  });

  it("rejects a color that is not #rrggbb", () => {
    expect(createHoldColorBody.safeParse({ name: "Yellow", hex: "yellow" }).success).toBe(false);
  });
});
