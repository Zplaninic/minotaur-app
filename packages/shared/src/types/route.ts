import { z } from "zod";
import { id } from "./common.js";
import { holdColorResponse } from "./holdColor.js";

// French grades from easiest to hardest, 3a to 9c. Boulders use the same scale.
// Mirrored by the Postgres enum french_grade.
export const FRENCH_GRADES = [
  "3a", "3a+", "3b", "3b+", "3c", "3c+",
  "4a", "4a+", "4b", "4b+", "4c", "4c+",
  "5a", "5a+", "5b", "5b+", "5c", "5c+",
  "6a", "6a+", "6b", "6b+", "6c", "6c+",
  "7a", "7a+", "7b", "7b+", "7c", "7c+",
  "8a", "8a+", "8b", "8b+", "8c", "8c+",
  "9a", "9a+", "9b", "9b+", "9c",
] as const;

export const frenchGrade = z.enum(FRENCH_GRADES);
export type FrenchGrade = z.infer<typeof frenchGrade>;

// The grades from `from` to `to`, both included. A missing end is open.
export const gradesBetween = (from?: FrenchGrade, to?: FrenchGrade): FrenchGrade[] => {
  const start = from === undefined ? 0 : FRENCH_GRADES.indexOf(from);
  const end = to === undefined ? FRENCH_GRADES.length - 1 : FRENCH_GRADES.indexOf(to);
  return FRENCH_GRADES.slice(start, end + 1);
};

// Mirrored by the Postgres enum hold_role.
export const holdRole = z.enum(["start", "hand", "foot", "finish"]);
export type HoldRole = z.infer<typeof holdRole>;

export const MAX_ROUTE_NAME_LENGTH = 80;
export const MAX_ROUTE_HOLDS = 100;

// A hold marked on the route's photo: an ellipse in coordinates that are
// shares of the photo's width (x) and height (y), from 0 to 1.
export const routeHold = z.object({
  role: holdRole,
  cx: z.number().min(0).max(1),
  cy: z.number().min(0).max(1),
  rx: z.number().gt(0).max(0.5),
  ry: z.number().gt(0).max(0.5),
});
export type RouteHold = z.infer<typeof routeHold>;

export const createRouteBody = z.object({
  sectorId: id,
  // Left out or blank means the route has no name.
  name: z
    .string()
    .trim()
    .max(MAX_ROUTE_NAME_LENGTH)
    .nullable()
    .default(null)
    .transform((name) => (name === "" ? null : name)),
  grade: frenchGrade,
  // Left out means no single hold color, e.g. a spray wall route.
  holdColorId: id.nullable().default(null),
  // A staff member who can log in.
  setterId: id,
  setOn: z.iso.date(),
});
export type CreateRouteBody = z.infer<typeof createRouteBody>;

// Replaces the whole route, except its photo and holds.
export const updateRouteBody = createRouteBody;
export type UpdateRouteBody = z.infer<typeof updateRouteBody>;

export const replaceRouteHoldsBody = z.object({
  holds: z.array(routeHold).max(MAX_ROUTE_HOLDS),
});
export type ReplaceRouteHoldsBody = z.infer<typeof replaceRouteHoldsBody>;

// The stored photo. version changes whenever the photo is replaced.
export const routePhotoResponse = z.object({
  version: z.string().min(1),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
});
export type RoutePhotoResponse = z.infer<typeof routePhotoResponse>;

export const routePersonResponse = z.object({
  id,
  name: z.string(),
  surname: z.string(),
});
export type RoutePersonResponse = z.infer<typeof routePersonResponse>;

// Mirrored by the Postgres enum ascent_status. From best to worst.
export const ascentStatus = z.enum(["flash", "sent", "project", "attempt"]);
export type AscentStatus = z.infer<typeof ascentStatus>;

// Whether a status means the route was climbed to the top without falling.
export const isSend = (status: AscentStatus): boolean => status === "flash" || status === "sent";

export const routeResponse = z.object({
  id,
  name: z.string().nullable(),
  grade: frenchGrade,
  sector: z.object({ id, name: z.string() }),
  holdColor: holdColorResponse.nullable(),
  setter: routePersonResponse,
  setOn: z.iso.date(),
  // Set when the route was taken down. Stripped routes keep their logs.
  strippedAt: z.iso.datetime().nullable(),
  photo: routePhotoResponse.nullable(),
  holdCount: z.number().int().min(0),
  // The logged-in member's best status on the route, or null without a log.
  myBestStatus: ascentStatus.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type RouteResponse = z.infer<typeof routeResponse>;

export const routeDetailResponse = routeResponse.extend({
  holds: z.array(routeHold),
});
export type RouteDetailResponse = z.infer<typeof routeDetailResponse>;

export const listRoutesQuery = z.object({
  sectorId: id.optional(),
  gradeFrom: frenchGrade.optional(),
  gradeTo: frenchGrade.optional(),
  holdColorId: id.optional(),
  // Only routes set on this day or later.
  setFrom: z.iso.date().optional(),
  // Stripped routes instead of the ones on the wall.
  stripped: z.stringbool().optional(),
});
export type ListRoutesQuery = z.infer<typeof listRoutesQuery>;

export const listRoutesResponse = z.object({
  items: z.array(routeResponse),
});
export type ListRoutesResponse = z.infer<typeof listRoutesResponse>;

export const routeParams = z.object({ id });
export type RouteParams = z.infer<typeof routeParams>;

// v only makes the photo's address change with its version, for caching.
export const routePhotoQuery = z.object({ v: z.string().optional() });
export type RoutePhotoQuery = z.infer<typeof routePhotoQuery>;

export const listRouteSettersResponse = z.object({
  items: z.array(routePersonResponse),
});
export type ListRouteSettersResponse = z.infer<typeof listRouteSettersResponse>;

export const createRouteLogBody = z.object({
  status: ascentStatus,
  climbedOn: z.iso.date(),
});
export type CreateRouteLogBody = z.infer<typeof createRouteLogBody>;

export const routeLogResponse = z.object({
  id,
  member: routePersonResponse,
  status: ascentStatus,
  climbedOn: z.iso.date(),
  createdAt: z.iso.datetime(),
});
export type RouteLogResponse = z.infer<typeof routeLogResponse>;

export const listRouteLogsResponse = z.object({
  items: z.array(routeLogResponse),
});
export type ListRouteLogsResponse = z.infer<typeof listRouteLogsResponse>;

export const routeLogParams = z.object({ id, logId: id });
export type RouteLogParams = z.infer<typeof routeLogParams>;

// Largest photo upload, in bytes. The web app sends a scaled-down JPEG well below it.
export const MAX_ROUTE_PHOTO_BYTES = 10 * 1024 * 1024;
