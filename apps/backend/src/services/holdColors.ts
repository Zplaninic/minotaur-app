import type { CreateHoldColorBody, HoldColorResponse, ListHoldColorsResponse, UpdateHoldColorBody } from "@repo/shared";
import type { Db } from "../db/client.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { Actor } from "./audit.js";
import { requireDbId, toApiId } from "./ids.js";

export const holdColorSelect = { id: true, name: true, hex: true } satisfies Prisma.HoldColorSelect;

type HoldColorRow = Prisma.HoldColorGetPayload<{ select: typeof holdColorSelect }>;

export const toHoldColorResponse = (color: HoldColorRow): HoldColorResponse => ({
  id: toApiId(color.id),
  name: color.name,
  hex: color.hex,
});

export const listHoldColors = async (db: Db, orgId: number): Promise<ListHoldColorsResponse> => {
  const colors = await db.holdColor.findMany({
    where: { orgId },
    select: holdColorSelect,
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return { items: colors.map(toHoldColorResponse) };
};

// A name already used in the org is a unique constraint error, answered as CONFLICT.
export const createHoldColor = async (db: Db, actor: Actor, body: CreateHoldColorBody): Promise<HoldColorResponse> =>
  toHoldColorResponse(await db.holdColor.create({ data: { orgId: actor.orgId, ...body }, select: holdColorSelect }));

// An unknown color is a record-not-found error, answered as NOT_FOUND.
export const updateHoldColor = async (
  db: Db,
  actor: Actor,
  holdColorId: string,
  body: UpdateHoldColorBody,
): Promise<HoldColorResponse> =>
  toHoldColorResponse(
    await db.holdColor.update({
      where: { id: requireDbId(holdColorId, "Hold color not found"), orgId: actor.orgId },
      data: body,
      select: holdColorSelect,
    }),
  );
