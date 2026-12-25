import {
  ascentStatus,
  frenchGrade,
  gradesBetween,
  holdsProblems,
  type AscentStatus,
  type CreateRouteBody,
  type FrenchGrade,
  type ListRouteSettersResponse,
  type ListRoutesQuery,
  type ListRoutesResponse,
  type RouteDetailResponse,
  type RouteHold,
  type RouteResponse,
  type RouteSort,
  type UpdateRouteBody,
} from "@repo/shared";
import { LOGIN_ROLES } from "@repo/shared/auth";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { FrenchGrade as DbFrenchGrade } from "../generated/prisma/enums.js";
import type { Actor } from "./audit.js";
import { toDbDate, toIsoDate } from "./dates.js";
import { holdColorSelect, toHoldColorResponse } from "./holdColors.js";
import { requireDbId, toApiId, toDbId } from "./ids.js";

// The database names grades g6a, g6a_plus, ...: identifiers cannot hold "+".
const toDbGrade = (grade: FrenchGrade): DbFrenchGrade => DbFrenchGrade[`g${grade.replace("+", "_plus")}` as keyof typeof DbFrenchGrade];
const fromDbGrade = (grade: DbFrenchGrade): FrenchGrade => frenchGrade.parse(grade.slice(1).replace("_plus", "+"));

const personSelect = { id: true, name: true, surname: true } satisfies Prisma.MemberSelect;

// The route with the logged-in member's own logs, for their best status.
const routeSelect = (memberId: number | null) =>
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
    logs: { where: { memberId: memberId ?? -1 }, select: { status: true } },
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

// How many members flashed or sent each route, by route id.
const sendCounts = async (db: Db, routeIds: readonly number[]): Promise<Map<number, number>> => {
  const sends = await db.routeLog.groupBy({
    by: ["routeId", "memberId"],
    where: { routeId: { in: [...routeIds] }, status: { in: ["flash", "sent"] } },
  });
  const counts = new Map<number, number>();
  for (const send of sends) {
    counts.set(send.routeId, (counts.get(send.routeId) ?? 0) + 1);
  }
  return counts;
};

const toRouteResponse = (route: RouteRow, sendCount: number): RouteResponse => {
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
    sendCount,
    setupProblems: photo ? holdsProblems(route.holds) : ["noPhoto"],
    myBestStatus: bestStatus(route.logs),
    createdAt: route.createdAt.toISOString(),
    updatedAt: route.updatedAt.toISOString(),
  };
};

const routeNotFound = (): AppError => new AppError("NOT_FOUND", 404, "Route not found");

// Postgres sorts the grade enum from easiest to hardest. Ties go newest first.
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

// today is the gym's calendar day, YYYY-MM-DD.
const requireSetByToday = (body: CreateRouteBody, today: string): void => {
  if (body.setOn > today) {
    throw new AppError("VALIDATION_ERROR", 400, "A route cannot be set after today");
  }
};

export const listRoutes = async (db: Db, actor: Actor, query: ListRoutesQuery): Promise<ListRoutesResponse> => {
  // An id that cannot exist matches no route.
  const holdColorId = query.holdColorId === undefined ? undefined : (toDbId(query.holdColorId) ?? -1);
  const routes = await db.route.findMany({
    where: {
      orgId: actor.orgId,
      strippedAt: query.stripped ? { not: null } : null,
      ...(holdColorId === undefined ? {} : { holdColorId }),
      ...(query.gradeFrom || query.gradeTo
        ? { grade: { in: gradesBetween(query.gradeFrom, query.gradeTo).map(toDbGrade) } }
        : {}),
      ...(query.setFrom ? { setOn: { gte: toDbDate(query.setFrom) } } : {}),
    },
    select: routeSelect(actor.memberId),
    orderBy: routeOrder(query.sort ?? "newest"),
  });
  const counts = await sendCounts(db, routes.map((route) => route.id));
  return { items: routes.map((route) => toRouteResponse(route, counts.get(route.id) ?? 0)) };
};

export const getRoute = async (db: Db, actor: Actor, routeId: string): Promise<RouteDetailResponse> => {
  const route = await db.route.findUnique({
    where: { id: requireDbId(routeId, "Route not found"), orgId: actor.orgId },
    select: { ...routeSelect(actor.memberId), ...holdsSelect },
  });
  if (!route) {
    throw routeNotFound();
  }
  const counts = await sendCounts(db, [route.id]);
  return { ...toRouteResponse(route, counts.get(route.id) ?? 0), holds: route.holds };
};

// Members who can log in: they set routes.
export const listRouteSetters = async (db: Db, orgId: number): Promise<ListRouteSettersResponse> => {
  const setters = await db.member.findMany({
    where: { orgId, deletedAt: null, role: { in: [...LOGIN_ROLES] } },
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
  const setter = await tx.member.findUnique({ where: { id: setterId, orgId, deletedAt: null }, select: { role: true } });
  const holdColor =
    holdColorId === null ? null : await tx.holdColor.findUnique({ where: { id: holdColorId, orgId }, select: { id: true } });
  if (!setter) {
    throw new AppError("NOT_FOUND", 404, "Setter not found");
  }
  if (!LOGIN_ROLES.some((role) => role === setter.role)) {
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
  const route = await db.route.findUnique({ where: { id, orgId: actor.orgId }, select: routeSelect(actor.memberId) });
  if (!route) {
    throw routeNotFound();
  }
  const counts = await sendCounts(db, [route.id]);
  return toRouteResponse(route, counts.get(route.id) ?? 0);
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
