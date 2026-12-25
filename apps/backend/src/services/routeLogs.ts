import {
  climbDateBounds,
  type CreateRouteLogBody,
  type ListRouteLogsResponse,
  type RouteLogResponse,
} from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { Actor } from "./audit.js";
import { isoDateIn, toDbDate, toIsoDate } from "./dates.js";
import { requireDbId, toApiId } from "./ids.js";

const routeLogSelect = {
  id: true,
  status: true,
  climbedOn: true,
  createdAt: true,
  member: { select: { id: true, name: true, surname: true } },
} satisfies Prisma.RouteLogSelect;

type RouteLogRow = Prisma.RouteLogGetPayload<{ select: typeof routeLogSelect }>;

const toRouteLogResponse = (log: RouteLogRow): RouteLogResponse => ({
  id: toApiId(log.id),
  member: { id: toApiId(log.member.id), name: log.member.name, surname: log.member.surname },
  status: log.status,
  climbedOn: toIsoDate(log.climbedOn),
  createdAt: log.createdAt.toISOString(),
});

const requireRoute = async (db: Db, orgId: number, routeId: string): Promise<number> => {
  const id = requireDbId(routeId, "Route not found");
  const route = await db.route.findUnique({ where: { id, orgId }, select: { id: true } });
  if (!route) {
    throw new AppError("NOT_FOUND", 404, "Route not found");
  }
  return id;
};

// Newest climb first.
export const listRouteLogs = async (db: Db, orgId: number, routeId: string): Promise<ListRouteLogsResponse> => {
  const id = await requireRoute(db, orgId, routeId);
  const logs = await db.routeLog.findMany({
    where: { routeId: id },
    select: routeLogSelect,
    orderBy: [{ climbedOn: "desc" }, { id: "desc" }],
  });
  return { items: logs.map(toRouteLogResponse) };
};

// Logs an ascent or attempt for the member making the request. A flash must
// be the member's first log on the route, and the climb lies between the day
// the route was set and today, or the day it was stripped, in the gym's time zone.
export const createRouteLog = async (
  db: Db,
  actor: Actor,
  routeId: string,
  body: CreateRouteLogBody,
  now: Date,
  timeZone: string,
): Promise<RouteLogResponse> => {
  if (actor.memberId === null) {
    throw new AppError("FORBIDDEN", 403, "Only a member can log an ascent");
  }
  const memberId = actor.memberId;
  const route = await db.route.findUnique({
    where: { id: requireDbId(routeId, "Route not found"), orgId: actor.orgId },
    select: { id: true, setOn: true, strippedAt: true },
  });
  if (!route) {
    throw new AppError("NOT_FOUND", 404, "Route not found");
  }
  const id = route.id;
  const bounds = climbDateBounds(
    { setOn: toIsoDate(route.setOn), strippedOn: route.strippedAt ? isoDateIn(route.strippedAt, timeZone) : null },
    isoDateIn(now, timeZone),
  );
  if (body.climbedOn < bounds.min || body.climbedOn > bounds.max) {
    throw new AppError("VALIDATION_ERROR", 400, "The climb must be between the day the route was set and today");
  }
  if (body.status === "flash" && (await db.routeLog.count({ where: { routeId: id, memberId } })) > 0) {
    throw new AppError("VALIDATION_ERROR", 400, "A flash must be the first log on the route");
  }
  const log = await db.routeLog.create({
    data: { routeId: id, memberId, status: body.status, climbedOn: toDbDate(body.climbedOn) },
    select: routeLogSelect,
  });
  return toRouteLogResponse(log);
};

// Members delete only their own logs; anyone else's is answered as not found.
export const deleteRouteLog = async (db: Db, actor: Actor, routeId: string, logId: string): Promise<void> => {
  const id = await requireRoute(db, actor.orgId, routeId);
  const { count } = await db.routeLog.deleteMany({
    where: { id: requireDbId(logId, "Log not found"), routeId: id, memberId: actor.memberId ?? -1 },
  });
  if (count === 0) {
    throw new AppError("NOT_FOUND", 404, "Log not found");
  }
};
