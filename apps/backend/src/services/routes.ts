import {
  ascentStatus,
  communityGrade,
  gradesBetween,
  holdsProblems,
  isSend,
  type AscentStatus,
  type CreateRouteBody,
  type FrenchGrade,
  type ListRouteSettersResponse,
  type ListRoutesQuery,
  type ListRoutesResponse,
  type RouteDetailResponse,
  type RouteHold,
  type RouteLogCounts,
  type RouteResponse,
  type RouteSort,
  type UpdateRouteBody,
} from "@repo/shared";
import { isStaffRole, STAFF_ROLES } from "@repo/shared/auth";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { Actor } from "./audit.js";
import { toDbDate, toIsoDate } from "./dates.js";
import { fromDbGrade, toDbGrade } from "./grades.js";
import { holdColorSelect, toHoldColorResponse } from "./holdColors.js";
import { requireDbId, toApiId, toDbId } from "./ids.js";

const personSelect = { id: true, name: true, surname: true } satisfies Prisma.UserSelect;

// The route with the logged-in user's own logs, for their best status.
const routeSelect = (userId: number | null) =>
  ({
    id: true,
    name: true,
    grade: true,
    setOn: true,
    strippedAt: true,
    photoFile: true,
    photoWidth: true,
    photoHeight: true,
    createdAt: true,
    updatedAt: true,
    holdColor: { select: holdColorSelect },
    setter: { select: personSelect },
    logs: { where: { userId: userId ?? -1 }, select: { status: true } },
    holds: { select: { role: true } },
  }) satisfies Prisma.RouteSelect;

type RouteRow = Prisma.RouteGetPayload<{ select: ReturnType<typeof routeSelect> }>;

const holdsSelect = {
  holds: { select: { role: true, cx: true, cy: true, rx: true, ry: true }, orderBy: { position: "asc" } },
} satisfies Prisma.RouteSelect;

// ascentStatus lists the statuses from best to worst.
const bestStatus = (logs: readonly { status: AscentStatus }[]): AscentStatus | null =>
  ascentStatus.options.find((status) => logs.some((log) => log.status === status)) ?? null;

const toPerson = (person: { id: number; name: string; surname: string }) => ({
  id: toApiId(person.id),
  name: person.name,
  surname: person.surname,
});

// What everyone's logs say about a route.
type RouteStats = {
  // How many users flashed or sent it.
  sendCount: number;
  communityGrade: FrenchGrade | null;
  gradeVotes: number;
  averageRating: number | null;
  ratingCount: number;
  logCounts: RouteLogCounts;
};

const emptyStats = (): RouteStats => ({
  sendCount: 0,
  communityGrade: null,
  gradeVotes: 0,
  averageRating: null,
  ratingCount: 0,
  logCounts: { flash: 0, sent: 0, project: 0, attempt: 0 },
});

type StatsLog = { userId: number; status: AscentStatus; grade: FrenchGrade | null; rating: number | null };

// Logs come newest first, so each user's first grade and rating are the ones that count.
const toRouteStats = (logs: readonly StatsLog[]): RouteStats => {
  const stats = emptyStats();
  const senders = new Set<number>();
  const grades = new Map<number, FrenchGrade>();
  const ratings = new Map<number, number>();
  for (const log of logs) {
    stats.logCounts[log.status] += 1;
    if (isSend(log.status)) {
      senders.add(log.userId);
    }
    if (log.grade !== null && !grades.has(log.userId)) {
      grades.set(log.userId, log.grade);
    }
    if (log.rating !== null && !ratings.has(log.userId)) {
      ratings.set(log.userId, log.rating);
    }
  }
  const ratingValues = [...ratings.values()];
  return {
    ...stats,
    sendCount: senders.size,
    communityGrade: communityGrade([...grades.values()]),
    gradeVotes: grades.size,
    averageRating: ratingValues.length === 0 ? null : ratingValues.reduce((sum, rating) => sum + rating, 0) / ratingValues.length,
    ratingCount: ratingValues.length,
  };
};

// The stats of each route, by route id.
const routeStats = async (db: Db, routeIds: readonly number[]): Promise<Map<number, RouteStats>> => {
  const logs = await db.routeLog.findMany({
    where: { routeId: { in: [...routeIds] } },
    select: { routeId: true, userId: true, status: true, grade: true, rating: true },
    orderBy: [{ climbedOn: "desc" }, { id: "desc" }],
  });
  const byRoute = new Map<number, StatsLog[]>();
  for (const log of logs) {
    const routeLogs = byRoute.get(log.routeId) ?? [];
    routeLogs.push({ ...log, grade: log.grade === null ? null : fromDbGrade(log.grade) });
    byRoute.set(log.routeId, routeLogs);
  }
  return new Map(routeIds.map((id) => [id, toRouteStats(byRoute.get(id) ?? [])]));
};

const toRouteResponse = (route: RouteRow, stats: RouteStats): RouteResponse => {
  const photo =
    route.photoFile && route.photoWidth && route.photoHeight
      ? { version: route.photoFile, width: route.photoWidth, height: route.photoHeight }
      : null;
  return {
    id: toApiId(route.id),
    name: route.name,
    grade: fromDbGrade(route.grade),
    holdColor: route.holdColor ? toHoldColorResponse(route.holdColor) : null,
    setter: toPerson(route.setter),
    setOn: toIsoDate(route.setOn),
    strippedAt: route.strippedAt?.toISOString() ?? null,
    photo,
    holdCount: route.holds.length,
    sendCount: stats.sendCount,
    setupProblems: photo ? holdsProblems(route.holds) : ["noPhoto"],
    myBestStatus: bestStatus(route.logs),
    communityGrade: stats.communityGrade,
    gradeVotes: stats.gradeVotes,
    averageRating: stats.averageRating,
    ratingCount: stats.ratingCount,
    createdAt: route.createdAt.toISOString(),
    updatedAt: route.updatedAt.toISOString(),
  };
};

const routeNotFound = (): AppError => new AppError("NOT_FOUND", 404, "Route not found");

// Postgres sorts the grade enum from easiest to hardest. Ties go newest
// first. Popular and rating sort the newest-first list in memory.
const routeOrder = (sort: RouteSort): Prisma.RouteOrderByWithRelationInput[] => {
  const newest: Prisma.RouteOrderByWithRelationInput[] = [{ setOn: "desc" }, { id: "desc" }];
  if (sort === "gradeAsc") {
    return [{ grade: "asc" }, ...newest];
  }
  if (sort === "gradeDesc") {
    return [{ grade: "desc" }, ...newest];
  }
  return newest;
};

// Array sort is stable, so ties keep the newest-first order.
const sortByStats = (routes: RouteResponse[], sort: RouteSort): RouteResponse[] => {
  if (sort === "popular") {
    return routes.toSorted((a, b) => b.sendCount - a.sendCount);
  }
  if (sort === "rating") {
    return routes.toSorted((a, b) => (b.averageRating ?? 0) - (a.averageRating ?? 0));
  }
  return routes;
};

// today is the gym's calendar day, YYYY-MM-DD.
const requireSetByToday = (body: CreateRouteBody, today: string): void => {
  if (body.setOn > today) {
    throw new AppError("VALIDATION_ERROR", 400, "A route cannot be set after today");
  }
};

export const listRoutes = async (db: Db, actor: Actor, query: ListRoutesQuery): Promise<ListRoutesResponse> => {
  // An id that cannot exist matches no route.
  const holdColorId = query.holdColorId === undefined ? undefined : (toDbId(query.holdColorId) ?? -1);
  const setterId = query.setterId === undefined ? undefined : (toDbId(query.setterId) ?? -1);
  const sort = query.sort ?? "newest";
  const routes = await db.route.findMany({
    where: {
      orgId: actor.orgId,
      strippedAt: query.stripped ? { not: null } : null,
      ...(holdColorId === undefined ? {} : { holdColorId }),
      ...(setterId === undefined ? {} : { setterId }),
      ...(query.gradeFrom || query.gradeTo
        ? { grade: { in: gradesBetween(query.gradeFrom, query.gradeTo).map(toDbGrade) } }
        : {}),
      ...(query.setFrom ? { setOn: { gte: toDbDate(query.setFrom) } } : {}),
    },
    select: routeSelect(actor.userId),
    orderBy: routeOrder(sort),
  });
  const { myStatus } = query;
  const mine =
    myStatus === undefined ? routes : routes.filter((route) => (bestStatus(route.logs) ?? "none") === myStatus);
  const stats = await routeStats(db, mine.map((route) => route.id));
  const items = mine.map((route) => toRouteResponse(route, stats.get(route.id) ?? emptyStats()));
  return { items: sortByStats(items, sort) };
};

export const getRoute = async (db: Db, actor: Actor, routeId: string): Promise<RouteDetailResponse> => {
  const route = await db.route.findUnique({
    where: { id: requireDbId(routeId, "Route not found"), orgId: actor.orgId },
    select: { ...routeSelect(actor.userId), ...holdsSelect },
  });
  if (!route) {
    throw routeNotFound();
  }
  const stats = (await routeStats(db, [route.id])).get(route.id) ?? emptyStats();
  return { ...toRouteResponse(route, stats), holds: route.holds, logCounts: stats.logCounts };
};

// The team: they set routes.
export const listRouteSetters = async (db: Db, orgId: number): Promise<ListRouteSettersResponse> => {
  const setters = await db.user.findMany({
    where: { orgId, deletedAt: null, role: { in: [...STAFF_ROLES] } },
    select: personSelect,
    orderBy: [{ name: "asc" }, { surname: "asc" }, { id: "asc" }],
  });
  return { items: setters.map(toPerson) };
};

// The database ids of the route's hold color and setter, once each is
// known to be in the org.
const resolveReferences = async (tx: Prisma.TransactionClient, orgId: number, body: CreateRouteBody) => {
  const setterId = requireDbId(body.setterId, "Setter not found");
  const holdColorId = body.holdColorId === null ? null : requireDbId(body.holdColorId, "Hold color not found");

  // One after another: a transaction runs one query at a time.
  const setter = await tx.user.findUnique({ where: { id: setterId, orgId, deletedAt: null }, select: { role: true } });
  const holdColor =
    holdColorId === null ? null : await tx.holdColor.findUnique({ where: { id: holdColorId, orgId }, select: { id: true } });
  if (!setter) {
    throw new AppError("NOT_FOUND", 404, "Setter not found");
  }
  if (!isStaffRole(setter.role)) {
    throw new AppError("VALIDATION_ERROR", 400, "The setter must be a trainer or an admin");
  }
  if (holdColorId !== null && !holdColor) {
    throw new AppError("NOT_FOUND", 404, "Hold color not found");
  }
  return { setterId, holdColorId };
};

const toRouteData = (body: CreateRouteBody) => ({
  name: body.name,
  grade: toDbGrade(body.grade),
  setOn: toDbDate(body.setOn),
});

// The route as listed. Read outside transactions: Prisma loads a route's
// relations with queries in parallel, which one transaction connection cannot run.
const readRoute = async (db: Db, actor: Actor, id: number): Promise<RouteResponse> => {
  const route = await db.route.findUnique({ where: { id, orgId: actor.orgId }, select: routeSelect(actor.userId) });
  if (!route) {
    throw routeNotFound();
  }
  const stats = await routeStats(db, [route.id]);
  return toRouteResponse(route, stats.get(route.id) ?? emptyStats());
};

export const createRoute = async (db: Db, actor: Actor, body: CreateRouteBody, today: string): Promise<RouteResponse> => {
  requireSetByToday(body, today);
  const id = await db.$transaction(async (tx) => {
    const references = await resolveReferences(tx, actor.orgId, body);
    const route = await tx.route.create({
      data: { orgId: actor.orgId, ...references, ...toRouteData(body) },
      select: { id: true },
    });
    return route.id;
  });
  return readRoute(db, actor, id);
};

// Replaces the route's details. Its photo, holds and logs stay.
export const updateRoute = async (
  db: Db,
  actor: Actor,
  routeId: string,
  body: UpdateRouteBody,
  today: string,
): Promise<RouteResponse> => {
  requireSetByToday(body, today);
  const id = requireDbId(routeId, "Route not found");
  await db.$transaction(async (tx) => {
    const existing = await tx.route.findUnique({ where: { id, orgId: actor.orgId }, select: { id: true } });
    if (!existing) {
      throw routeNotFound();
    }
    const references = await resolveReferences(tx, actor.orgId, body);
    await tx.route.update({ where: { id }, data: { ...references, ...toRouteData(body) }, select: { id: true } });
  });
  return readRoute(db, actor, id);
};

// Takes the route down. Stripping it again keeps the first date.
export const stripRoute = async (db: Db, actor: Actor, routeId: string, now: Date): Promise<RouteResponse> => {
  const id = requireDbId(routeId, "Route not found");
  await db.route.updateMany({ where: { id, orgId: actor.orgId, strippedAt: null }, data: { strippedAt: now } });
  return readRoute(db, actor, id);
};

// Puts a stripped route back on the wall.
export const unstripRoute = async (db: Db, actor: Actor, routeId: string): Promise<RouteResponse> => {
  const id = requireDbId(routeId, "Route not found");
  await db.route.updateMany({ where: { id, orgId: actor.orgId }, data: { strippedAt: null } });
  return readRoute(db, actor, id);
};

// Replaces every hold of the route. Holds are marked on the photo, so the
// route needs one first.
export const replaceRouteHolds = async (
  db: Db,
  actor: Actor,
  routeId: string,
  holds: readonly RouteHold[],
): Promise<RouteDetailResponse> => {
  const id = requireDbId(routeId, "Route not found");
  await db.$transaction(async (tx) => {
    const route = await tx.route.findUnique({ where: { id, orgId: actor.orgId }, select: { photoFile: true } });
    if (!route) {
      throw routeNotFound();
    }
    if (route.photoFile === null) {
      throw new AppError("VALIDATION_ERROR", 400, "Add a photo before marking holds");
    }
    await tx.routeHold.deleteMany({ where: { routeId: id } });
    await tx.routeHold.createMany({ data: holds.map((hold, position) => ({ routeId: id, position, ...hold })) });
    await tx.route.update({ where: { id }, data: { updatedAt: new Date() } });
  });
  return getRoute(db, actor, routeId);
};
