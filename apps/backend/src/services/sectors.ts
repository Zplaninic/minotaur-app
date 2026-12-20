import type { CreateSectorBody, ListSectorsResponse, SectorResponse, UpdateSectorBody } from "@repo/shared";
import type { Db } from "../db/client.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { Actor } from "./audit.js";
import { requireDbId, toApiId } from "./ids.js";

const sectorSelect = {
  id: true,
  name: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { routes: { where: { strippedAt: null } } } },
} satisfies Prisma.SectorSelect;

type SectorRow = Prisma.SectorGetPayload<{ select: typeof sectorSelect }>;

const toSectorResponse = (sector: SectorRow): SectorResponse => ({
  id: toApiId(sector.id),
  name: sector.name,
  routeCount: sector._count.routes,
  createdAt: sector.createdAt.toISOString(),
  updatedAt: sector.updatedAt.toISOString(),
});

export const listSectors = async (db: Db, orgId: number): Promise<ListSectorsResponse> => {
  const sectors = await db.sector.findMany({ where: { orgId }, select: sectorSelect, orderBy: [{ name: "asc" }, { id: "asc" }] });
  return { items: sectors.map(toSectorResponse) };
};

// A name already used in the org is a unique constraint error, answered as CONFLICT.
export const createSector = async (db: Db, actor: Actor, body: CreateSectorBody): Promise<SectorResponse> =>
  toSectorResponse(await db.sector.create({ data: { orgId: actor.orgId, name: body.name }, select: sectorSelect }));

// An unknown sector is a record-not-found error, answered as NOT_FOUND.
export const updateSector = async (
  db: Db,
  actor: Actor,
  sectorId: string,
  body: UpdateSectorBody,
): Promise<SectorResponse> =>
  toSectorResponse(
    await db.sector.update({
      where: { id: requireDbId(sectorId, "Sector not found"), orgId: actor.orgId },
      data: { name: body.name },
      select: sectorSelect,
    }),
  );
