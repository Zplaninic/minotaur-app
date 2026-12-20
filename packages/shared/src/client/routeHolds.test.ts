import { describe, expect, it } from "vitest";
import type { RouteHold } from "../types/route.js";
import { addHold, moveHold, nextHoldRole, removeHold, resizeHold, scaleHold, setHoldRole, toPhotoPoint } from "./routeHolds.js";

const portrait = { width: 1200, height: 1600 };
const hold: RouteHold = { role: "hand", cx: 0.5, cy: 0.5, rx: 0.02, ry: 0.02 };

describe("addHold", () => {
  it("adds a round hand hold at the point", () => {
    const [added] = addHold([], portrait, 0.25, 0.75);
    expect(added).toMatchObject({ role: "hand", cx: 0.25, cy: 0.75 });
    // Round on a portrait photo: the same size in pixels both ways.
    expect((added?.rx ?? 0) * portrait.width).toBeCloseTo((added?.ry ?? 0) * portrait.height);
  });

  it("adds nothing to a full route", () => {
    const full = Array.from({ length: 100 }, () => hold);
    expect(addHold(full, portrait, 0.1, 0.1)).toHaveLength(100);
  });
});

describe("moveHold and resizeHold", () => {
  it("keeps the center inside the photo", () => {
    expect(moveHold([hold], 0, 1.5, -0.2)[0]).toMatchObject({ cx: 1, cy: 0 });
  });

  it("sets the radii to the distance from the center", () => {
    const [resized] = resizeHold([hold], 0, 0.6, 0.45);
    expect(resized?.rx).toBeCloseTo(0.1);
    expect(resized?.ry).toBeCloseTo(0.05);
  });

  it("never shrinks a hold to nothing", () => {
    expect(resizeHold([hold], 0, 0.5, 0.5)[0]?.rx).toBeGreaterThan(0);
    expect(scaleHold([hold], 0, 0)[0]?.ry).toBeGreaterThan(0);
  });
});

describe("roles", () => {
  it("cycles start, hand, foot, finish", () => {
    expect(["start", "hand", "foot", "finish"].map((role) => nextHoldRole(role as RouteHold["role"]))).toEqual([
      "hand",
      "foot",
      "finish",
      "start",
    ]);
  });

  it("changes only the chosen hold", () => {
    expect(setHoldRole([hold, hold], 1, "finish").map((h) => h.role)).toEqual(["hand", "finish"]);
  });
});

describe("removeHold", () => {
  it("removes the chosen hold", () => {
    expect(removeHold([hold, { ...hold, role: "foot" }], 0)).toEqual([{ ...hold, role: "foot" }]);
  });
});

describe("toPhotoPoint", () => {
  it("turns a pointer position into photo shares", () => {
    expect(toPhotoPoint(150, 300, { left: 100, top: 100, width: 200, height: 400 })).toEqual({ x: 0.25, y: 0.5 });
  });
});
