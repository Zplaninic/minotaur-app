import type { RouteHold } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { holdAt, isOnHandle } from "./holdTouch";

const box = { left: 0, top: 0, width: 400, height: 500 };
const hold = (cx: number, cy: number, radius = 0.01): RouteHold => ({ role: "hand", cx, cy, rx: radius, ry: radius });

describe("holdAt", () => {
  it("finds a tiny hold from a finger's width away, but not further", () => {
    const holds = [hold(0.5, 0.5)];
    expect(holdAt(holds, box, 215, 250)).toBe(0);
    expect(holdAt(holds, box, 230, 250)).toBeNull();
  });

  it("takes the closest of two small holds", () => {
    const holds = [hold(0.5, 0.5), hold(0.55, 0.5)];
    expect(holdAt(holds, box, 208, 250)).toBe(0);
    expect(holdAt(holds, box, 213, 250)).toBe(1);
  });

  it("prefers a small hold to the volume it sits on", () => {
    expect(holdAt([hold(0.5, 0.5, 0.3), hold(0.52, 0.5)], box, 200, 250)).toBe(1);
  });
});

describe("isOnHandle", () => {
  it("is on the handle only near it and not closer to the hold's middle", () => {
    const handle = { x: 0.55, y: 0.54 };
    expect(isOnHandle(hold(0.5, 0.5), handle, box, 220, 270)).toBe(true);
    expect(isOnHandle(hold(0.5, 0.5), handle, box, 202, 252)).toBe(false);
    expect(isOnHandle(hold(0.5, 0.5), handle, box, 260, 300)).toBe(false);
  });
});
