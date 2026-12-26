import {
  climbDateBounds,
  isSend,
  type CreateRouteLogBody,
  type ListRouteLogsResponse,
  type RouteLogResponse,
  type UpdateRouteLogBody,
} from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { Actor } from "./audit.js";
import { isoDateIn, toDbDate, toIsoDate } from "./dates.js";
import { fromDbGrade, toDbGrade } from "./grades.js";
import { requireDbId, toApiId } from "./ids.js";

const routeLogSelect = {
  id: true,
  status: true,
  climbedOn: true,
  grade: true,
  rating: true,
  createdAt: true,
  user: { select: { id: true, name: true, surname: true } },
} satisfies Prisma.RouteLogSelect;

type RouteLogRow = Prisma.RouteLogGetPayload<{ select: typeof routeLogSelect }>;

const toRouteLogResponse = (log: RouteLogRow): RouteLogResponse => ({
  id: toApiId(log.id),
  user: { id: toApiId(log.user.id), name: log.user.name, surname: log.user.surname },
  status: log.status,
  climbedOn: toIsoDate(log.climbedOn),
  grade: log.grade === null ? null : fromDbGrade(log.grade),
  rating: log.rating,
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

// Everyone's sends and the user's own attempts, newest climb first.
// Attempts are private.
export const listRouteLogs = async (db: Db, actor: Actor, routeId: string): Promise<ListRouteLogsResponse> => {
  const id = await requireRoute(db, actor.orgId, routeId);
  const logs = await db.routeLog.findMany({
    where: { routeId: id, OR: [{ status: { not: "attempt" } }, { userId: actor.userId ?? -1 }] },
    select: routeLogSelect,
    orderBy: [{ climbedOn: "desc" }, { id: "desc" }],
  });
  return { items: logs.map(toRouteLogResponse) };
};

const requireUser = (actor: Actor): number => {
  if (actor.userId === null) {
    throw new AppError("FORBIDDEN", 403, "Only a user can log an ascent");
  }
  return actor.userId;
};

// The rules a log must keep, whether new or edited; `logId` is the log being
// edited, which does not count against them. The climb lies between the day
// the route was set and today, or the day it was stripped, in the gym's time
// zone. A flash must be the user's only log on the route, and a user has at
// most one send of a route: after it they edit that send.
const requireLogAllowed = async (
  tx: Prisma.TransactionClient,
  actor: Actor,
  route: { id: number; setOn: Date; strippedAt: Date | null },
  body: CreateRouteLogBody,
  now: Date,
  timeZone: string,
  logId?: number,
): Promise<void> => {
  const bounds = climbDateBounds(
    { setOn: toIsoDate(route.setOn), strippedOn: route.strippedAt ? isoDateIn(route.strippedAt, timeZone) : null },
    isoDateIn(now, timeZone),
  );
  if (body.climbedOn < bounds.min || body.climbedOn > bounds.max) {
    throw new AppError("VALIDATION_ERROR", 400, "The climb must be between the day the route was set and today");
  }
  const others = await tx.routeLog.findMany({
    where: { routeId: route.id, userId: actor.userId ?? -1, ...(logId === undefined ? {} : { id: { not: logId } }) },
    select: { status: true },
  });
  if (body.status === "flash" && others.length > 0) {
    throw new AppError("VALIDATION_ERROR", 400, "A flash must be the first log on the route");
  }
  if (others.some((log) => isSend(log.status))) {
    throw new AppError("CONFLICT", 409, "The route is already sent: edit that send instead");
  }
};

const findRoute = async (tx: Prisma.TransactionClient, orgId: number, routeId: string) => {
  const route = await tx.route.findUnique({
    where: { id: requireDbId(routeId, "Route not found"), orgId },
    select: { id: true, setOn: true, strippedAt: true },
  });
  if (!route) {
    throw new AppError("NOT_FOUND", 404, "Route not found");
  }
  return route;
};

const toLogData = (body: CreateRouteLogBody) => ({
  status: body.status,
  climbedOn: toDbDate(body.climbedOn),
  grade: body.grade == null ? null : toDbGrade(body.grade),
  rating: body.rating ?? null,
});

// Logs an ascent or attempt for the user making the request.
export const createRouteLog = async (
  db: Db,
  actor: Actor,
  routeId: string,
  body: CreateRouteLogBody,
  now: Date,
  timeZone: string,
): Promise<RouteLogResponse> => {
  const userId = requireUser(actor);
  return db.$transaction(async (tx) => {
    const route = await findRoute(tx, actor.orgId, routeId);
    await requireLogAllowed(tx, actor, route, body, now, timeZone);
    const log = await tx.routeLog.create({
      data: { routeId: route.id, userId, ...toLogData(body) },
      select: routeLogSelect,
    });
    return toRouteLogResponse(log);
  });
};

// Replaces one of the user's own logs; anyone else's is answered as not found.
export const updateRouteLog = async (
  db: Db,
  actor: Actor,
  routeId: string,
  logId: string,
  body: UpdateRouteLogBody,
  now: Date,
  timeZone: string,
): Promise<RouteLogResponse> => {
  const userId = requireUser(actor);
  const id = requireDbId(logId, "Log not found");
  return db.$transaction(async (tx) => {
    const route = await findRoute(tx, actor.orgId, routeId);
    const existing = await tx.routeLog.findUnique({ where: { id, routeId: route.id, userId }, select: { id: true } });
    if (!existing) {
      throw new AppError("NOT_FOUND", 404, "Log not found");
    }
    await requireLogAllowed(tx, actor, route, body, now, timeZone, id);
    return toRouteLogResponse(await tx.routeLog.update({ where: { id }, data: toLogData(body), select: routeLogSelect }));
  });
};

// Users delete only their own logs; anyone else's is answered as not found.
export const deleteRouteLog = async (db: Db, actor: Actor, routeId: string, logId: string): Promise<void> => {
  const id = await requireRoute(db, actor.orgId, routeId);
  const { count } = await db.routeLog.deleteMany({
    where: { id: requireDbId(logId, "Log not found"), routeId: id, userId: actor.userId ?? -1 },
  });
  if (count === 0) {
    throw new AppError("NOT_FOUND", 404, "Log not found");
  }
};
