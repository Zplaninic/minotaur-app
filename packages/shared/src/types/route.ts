import { z } from "zod";
import { id } from "./common.js";
import { gradeBandResponse } from "./gradeBand.js";
import { frenchGrade } from "./grade.js";

// Mirrored by the Postgres enum hold_role.
export const holdRole = z.enum(["start", "hand", "finish"]);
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

// A complete route has one or two start holds (one per hand) and a finish of
// one or two holds.
export const MAX_START_HOLDS = 2;
export const MAX_FINISH_HOLDS = 2;

// What keeps a route from being completely set up.
export const routeSetupProblem = z.enum(["noPhoto", "noStart", "tooManyStarts", "noFinish", "tooManyFinishes"]);
export type RouteSetupProblem = z.infer<typeof routeSetupProblem>;

export const holdsProblems = (holds: readonly { role: HoldRole }[]): RouteSetupProblem[] => {
  const starts = holds.filter((hold) => hold.role === "start").length;
  const finishes = holds.filter((hold) => hold.role === "finish").length;
  return [
    ...(starts === 0 ? (["noStart"] as const) : starts > MAX_START_HOLDS ? (["tooManyStarts"] as const) : []),
    ...(finishes === 0 ? (["noFinish"] as const) : finishes > MAX_FINISH_HOLDS ? (["tooManyFinishes"] as const) : []),
  ];
};

export const createRouteBody = z.object({
  // Left out or blank means the route has no name.
  name: z
    .string()
    .trim()
    .max(MAX_ROUTE_NAME_LENGTH)
    .nullable()
    .default(null)
    .transform((name) => (name === "" ? null : name)),
  grade: frenchGrade,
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

// A setter or a climber who logged the route; id is the user's id.
export const routePersonResponse = z.object({
  id,
  name: z.string(),
  surname: z.string(),
});
export type RoutePersonResponse = z.infer<typeof routePersonResponse>;

// Mirrored by the Postgres enum ascent_status. From best to worst. Flash and
// redpoint are sends, which everyone sees; attempts are private to the climber.
export const ascentStatus = z.enum(["flash", "redpoint", "attempt"]);
export type AscentStatus = z.infer<typeof ascentStatus>;

// Whether a status means the route was climbed to the top without falling.
export const isSend = (status: AscentStatus): boolean => status === "flash" || status === "redpoint";

// A flash is a send on the first try, so only a member's first log on a route
// can be one. myBestStatus is null exactly when the member has no log yet.
export const canLogFlash = (myBestStatus: AscentStatus | null): boolean => myBestStatus === null;

// The days a climb of the route can be logged on, both YYYY-MM-DD and
// included: from the day it was set to today, or to the day it was stripped.
export const climbDateBounds = (
  route: { setOn: string; strippedOn: string | null },
  today: string,
): { min: string; max: string } => ({
  min: route.setOn,
  max: route.strippedOn !== null && route.strippedOn < today ? route.strippedOn : today,
});

export const routeResponse = z.object({
  id,
  name: z.string().nullable(),
  grade: frenchGrade,
  // The org's grade band the grade falls in: null when none covers it.
  gradeBand: gradeBandResponse.nullable(),
  setter: routePersonResponse,
  setOn: z.iso.date(),
  // Set when the route was taken down. Stripped routes keep their logs.
  strippedAt: z.iso.datetime().nullable(),
  photo: routePhotoResponse.nullable(),
  holdCount: z.number().int().min(0),
  // How many members flashed or redpointed the route.
  sendCount: z.number().int().min(0),
  // Empty for a complete route. Only noPhoto while the route has no photo.
  setupProblems: z.array(routeSetupProblem),
  // The logged-in member's best status on the route, or null without a log.
  myBestStatus: ascentStatus.nullable(),
  // From each climber's newest log with a grade: null without any.
  communityGrade: frenchGrade.nullable(),
  gradeVotes: z.number().int().min(0),
  // From each climber's newest log with a rating, 1 to 5: null without any.
  averageRating: z.number().min(1).max(5).nullable(),
  ratingCount: z.number().int().min(0),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type RouteResponse = z.infer<typeof routeResponse>;

// How many flashes and redpoints the route has: one per climber at most.
export const routeLogCounts = z.object({
  flash: z.number().int().min(0),
  redpoint: z.number().int().min(0),
});
export type RouteLogCounts = z.infer<typeof routeLogCounts>;

export const routeDetailResponse = routeResponse.extend({
  holds: z.array(routeHold),
  logCounts: routeLogCounts,
});
export type RouteDetailResponse = z.infer<typeof routeDetailResponse>;

// newest: by set day, newest first. gradeAsc: easiest first. gradeDesc: hardest first.
// popular: most sends first. rating: best average rating first, unrated last.
export const routeSort = z.enum(["newest", "gradeAsc", "gradeDesc", "popular", "rating"]);
export type RouteSort = z.infer<typeof routeSort>;

// The logged-in member's best status on a route, or none for routes they have not logged.
export const myStatusFilter = z.enum([...ascentStatus.options, "none"]);
export type MyStatusFilter = z.infer<typeof myStatusFilter>;

export const listRoutesQuery = z.object({
  gradeFrom: frenchGrade.optional(),
  gradeTo: frenchGrade.optional(),
  // Only routes set on this day or later.
  setFrom: z.iso.date().optional(),
  // Stripped routes instead of the ones on the wall.
  stripped: z.stringbool().optional(),
  setterId: id.optional(),
  myStatus: myStatusFilter.optional(),
  // Left out means newest.
  sort: routeSort.optional(),
});
export type ListRoutesQuery = z.infer<typeof listRoutesQuery>;

export const listRoutesResponse = z.object({
  items: z.array(routeResponse),
});
export type ListRoutesResponse = z.infer<typeof listRoutesResponse>;

export const routeParams = z.object({ id });
export type RouteParams = z.infer<typeof routeParams>;

// Left out: the photo as uploaded. small: a scaled-down copy for lists.
export const routePhotoSize = z.enum(["small"]);
export type RoutePhotoSize = z.infer<typeof routePhotoSize>;

// v only makes the photo's address change with its version, for caching.
export const routePhotoQuery = z.object({ v: z.string().optional(), size: routePhotoSize.optional() });
export type RoutePhotoQuery = z.infer<typeof routePhotoQuery>;

// Left out: the whole team, who can set routes. onWall or stripped: only the
// users who set a route on the wall, or a stripped one, for filtering by setter.
export const listRouteSettersQuery = z.object({
  withRoutes: z.enum(["onWall", "stripped"]).optional(),
});
export type ListRouteSettersQuery = z.infer<typeof listRouteSettersQuery>;

export const listRouteSettersResponse = z.object({
  items: z.array(routePersonResponse),
});
export type ListRouteSettersResponse = z.infer<typeof listRouteSettersResponse>;

export const routeRating = z.number().int().min(1).max(5);

// A grade is a judgment of the whole route, so only a send can give one.
export const createRouteLogBody = z
  .object({
    status: ascentStatus,
    climbedOn: z.iso.date(),
    grade: frenchGrade.nullable().optional(),
    rating: routeRating.nullable().optional(),
  })
  .refine((body) => body.grade == null || isSend(body.status), {
    path: ["grade"],
    message: "Only a flash or a send can give a grade",
  });
export type CreateRouteLogBody = z.infer<typeof createRouteLogBody>;

// Replaces the whole log, with the same rules as logging it.
export const updateRouteLogBody = createRouteLogBody;
export type UpdateRouteLogBody = z.infer<typeof updateRouteLogBody>;

export const routeLogResponse = z.object({
  id,
  user: routePersonResponse,
  status: ascentStatus,
  climbedOn: z.iso.date(),
  grade: frenchGrade.nullable(),
  rating: routeRating.nullable(),
  createdAt: z.iso.datetime(),
});
export type RouteLogResponse = z.infer<typeof routeLogResponse>;

export const listRouteLogsResponse = z.object({
  items: z.array(routeLogResponse),
});
export type ListRouteLogsResponse = z.infer<typeof listRouteLogsResponse>;

export const routeLogParams = z.object({ id, logId: id });
export type RouteLogParams = z.infer<typeof routeLogParams>;

export const MAX_ROUTE_COMMENT_LENGTH = 1000;

// A comment on a route by anyone who can see it, such as beta or a loose hold.
export const createRouteCommentBody = z.object({
  text: z.string().trim().min(1).max(MAX_ROUTE_COMMENT_LENGTH),
});
export type CreateRouteCommentBody = z.infer<typeof createRouteCommentBody>;

export const routeCommentResponse = z.object({
  id,
  user: routePersonResponse,
  text: z.string(),
  createdAt: z.iso.datetime(),
});
export type RouteCommentResponse = z.infer<typeof routeCommentResponse>;

export const listRouteCommentsResponse = z.object({
  items: z.array(routeCommentResponse),
});
export type ListRouteCommentsResponse = z.infer<typeof listRouteCommentsResponse>;

export const routeCommentParams = z.object({ id, commentId: id });
export type RouteCommentParams = z.infer<typeof routeCommentParams>;

// Largest photo upload, in bytes. The web app sends a scaled-down JPEG well below it.
export const MAX_ROUTE_PHOTO_BYTES = 10 * 1024 * 1024;
