import type { RouteHold } from "@repo/shared";

// Finding the hold a finger meant. Everything is in screen pixels, so small
// holds stay easy to hit however far the photo is zoomed.

type Box = { left: number; top: number; width: number; height: number };

// How far from its center a hold, or its resize handle, still answers a finger.
export const TOUCH_REACH_PX = 22;

// The hold under a finger, or the closest one within reach.
export const holdAt = (holds: readonly RouteHold[], box: Box, clientX: number, clientY: number): number | null => {
  const hits = holds.flatMap((hold, index) => {
    const dx = clientX - box.left - hold.cx * box.width;
    const dy = clientY - box.top - hold.cy * box.height;
    const rx = Math.max(hold.rx * box.width, TOUCH_REACH_PX);
    const ry = Math.max(hold.ry * box.height, TOUCH_REACH_PX);
    return (dx / rx) ** 2 + (dy / ry) ** 2 <= 1 ? [{ index, distance: Math.hypot(dx, dy), area: rx * ry }] : [];
  });
  // A small hold on a big volume wins over the volume around it.
  const [best] = hits.toSorted((a, b) => a.area - b.area || a.distance - b.distance);
  return best?.index ?? null;
};

// Whether a finger is on the resize handle, given in photo shares, and not
// closer to the middle of the hold.
export const isOnHandle = (
  hold: RouteHold,
  handle: { x: number; y: number },
  box: Box,
  clientX: number,
  clientY: number,
): boolean => {
  const distanceTo = (x: number, y: number) =>
    Math.hypot(clientX - box.left - x * box.width, clientY - box.top - y * box.height);
  const toHandle = distanceTo(handle.x, handle.y);
  return toHandle <= TOUCH_REACH_PX && toHandle < distanceTo(hold.cx, hold.cy);
};
