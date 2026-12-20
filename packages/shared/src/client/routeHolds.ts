import { holdRole, MAX_ROUTE_HOLDS, type HoldRole, type RouteHold } from "../types/route.js";

// Pure helpers for the hold editor. Coordinates are shares of the photo's
// width (x) and height (y), as stored.

export type PhotoSize = { width: number; height: number };

// A new hold's radius as a share of the photo's longer side, so it looks round.
export const DEFAULT_HOLD_RADIUS = 0.02;
export const MIN_HOLD_RADIUS = 0.004;
export const MAX_HOLD_RADIUS = 0.5;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

// Radii in photo shares for a circle of `radius` times the longer side.
const roundRadii = (size: PhotoSize, radius: number): { rx: number; ry: number } => {
  const longer = Math.max(size.width, size.height);
  return {
    rx: clamp((radius * longer) / size.width, MIN_HOLD_RADIUS, MAX_HOLD_RADIUS),
    ry: clamp((radius * longer) / size.height, MIN_HOLD_RADIUS, MAX_HOLD_RADIUS),
  };
};

// Adds a round hand hold centered on the point, unless the route is full.
export const addHold = (holds: readonly RouteHold[], size: PhotoSize, x: number, y: number): RouteHold[] =>
  holds.length >= MAX_ROUTE_HOLDS
    ? [...holds]
    : [...holds, { role: "hand", cx: clamp(x, 0, 1), cy: clamp(y, 0, 1), ...roundRadii(size, DEFAULT_HOLD_RADIUS) }];

export const moveHold = (holds: readonly RouteHold[], index: number, x: number, y: number): RouteHold[] =>
  holds.map((hold, i) => (i === index ? { ...hold, cx: clamp(x, 0, 1), cy: clamp(y, 0, 1) } : hold));

// Moves the hold's edge to the point: its radii become the distance from the center.
export const resizeHold = (holds: readonly RouteHold[], index: number, x: number, y: number): RouteHold[] =>
  holds.map((hold, i) =>
    i === index
      ? {
          ...hold,
          rx: clamp(Math.abs(x - hold.cx), MIN_HOLD_RADIUS, MAX_HOLD_RADIUS),
          ry: clamp(Math.abs(y - hold.cy), MIN_HOLD_RADIUS, MAX_HOLD_RADIUS),
        }
      : hold,
  );

// Grows or shrinks the hold by a factor, keeping its shape.
export const scaleHold = (holds: readonly RouteHold[], index: number, factor: number): RouteHold[] =>
  holds.map((hold, i) =>
    i === index
      ? {
          ...hold,
          rx: clamp(hold.rx * factor, MIN_HOLD_RADIUS, MAX_HOLD_RADIUS),
          ry: clamp(hold.ry * factor, MIN_HOLD_RADIUS, MAX_HOLD_RADIUS),
        }
      : hold,
  );

export const setHoldRole = (holds: readonly RouteHold[], index: number, role: HoldRole): RouteHold[] =>
  holds.map((hold, i) => (i === index ? { ...hold, role } : hold));

// The role after this one, back to the first after the last: start, hand, foot, finish.
export const nextHoldRole = (role: HoldRole): HoldRole => {
  const roles = holdRole.options;
  return roles[(roles.indexOf(role) + 1) % roles.length] ?? "hand";
};

export const removeHold = (holds: readonly RouteHold[], index: number): RouteHold[] =>
  holds.filter((_hold, i) => i !== index);

// A point in an element showing the photo, as photo shares.
export const toPhotoPoint = (
  clientX: number,
  clientY: number,
  box: { left: number; top: number; width: number; height: number },
): { x: number; y: number } => ({
  x: clamp((clientX - box.left) / box.width, 0, 1),
  y: clamp((clientY - box.top) / box.height, 0, 1),
});
