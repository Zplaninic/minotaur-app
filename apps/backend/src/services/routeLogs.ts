import type { CreateRouteLogBody, ListRouteLogsResponse, RouteLogResponse } from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { Actor } from "./audit.js";
import { toDbDate, toIsoDate } from "./dates.js";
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

// Logs an ascent or attempt for the member making the request.
export const createRouteLog = async (
  db: Db,
  actor: Actor,
  routeId: string,
  body: CreateRouteLogBody,
): Promise<RouteLogResponse> => {
  if (actor.memberId === null) {
    throw new AppError("FORBIDDEN", 403, "Only a member can log an ascent");
  }
  const memberId = actor.memberId;
  const id = await requireRoute(db, actor.orgId, routeId);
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
