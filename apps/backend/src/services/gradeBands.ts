import {
  bandsOverlap,
  type CreateGradeBandBody,
  type GradeBandResponse,
  type ListGradeBandsResponse,
  type UpdateGradeBandBody,
} from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import type { Actor } from "./audit.js";
import { fromDbGrade, toDbGrade } from "./grades.js";
import { requireDbId, toApiId } from "./ids.js";

const gradeBandSelect = { id: true, name: true, hex: true, gradeFrom: true, gradeTo: true } satisfies Prisma.GradeBandSelect;

type GradeBandRow = Prisma.GradeBandGetPayload<{ select: typeof gradeBandSelect }>;

const toGradeBandResponse = (band: GradeBandRow): GradeBandResponse => ({
  id: toApiId(band.id),
  name: band.name,
  hex: band.hex,
  gradeFrom: fromDbGrade(band.gradeFrom),
  gradeTo: fromDbGrade(band.gradeTo),
});

const bandNotFound = (): AppError => new AppError("NOT_FOUND", 404, "Grade band not found");

// Easiest band first. Postgres sorts the grade enum from easiest to hardest.
export const listGradeBands = async (db: Db | Prisma.TransactionClient, orgId: number): Promise<ListGradeBandsResponse> => {
  const bands = await db.gradeBand.findMany({
    where: { orgId },
    select: gradeBandSelect,
    orderBy: [{ gradeFrom: "asc" }, { id: "asc" }],
  });
  return { items: bands.map(toGradeBandResponse) };
};

const toBandData = (body: CreateGradeBandBody) => ({
  name: body.name,
  hex: body.hex,
  gradeFrom: toDbGrade(body.gradeFrom),
  gradeTo: toDbGrade(body.gradeTo),
});

// Bands of an org never share a grade, so every grade has at most one color.
const requireNoOverlap = async (
  tx: Prisma.TransactionClient,
  orgId: number,
  body: CreateGradeBandBody,
  exceptId?: string,
): Promise<void> => {
  const { items } = await listGradeBands(tx, orgId);
  const clash = items.find((band) => band.id !== exceptId && bandsOverlap(band, body));
  if (clash) {
    throw new AppError("GRADE_BAND_OVERLAP", 409, "The range shares a grade with another band");
  }
};

// A name already used in the org is a unique constraint error, answered as CONFLICT.
export const createGradeBand = async (db: Db, actor: Actor, body: CreateGradeBandBody): Promise<GradeBandResponse> =>
  db.$transaction(async (tx) => {
    await requireNoOverlap(tx, actor.orgId, body);
    return toGradeBandResponse(
      await tx.gradeBand.create({ data: { orgId: actor.orgId, ...toBandData(body) }, select: gradeBandSelect }),
    );
  });

export const updateGradeBand = async (
  db: Db,
  actor: Actor,
  gradeBandId: string,
  body: UpdateGradeBandBody,
): Promise<GradeBandResponse> => {
  const id = requireDbId(gradeBandId, "Grade band not found");
  return db.$transaction(async (tx) => {
    const existing = await tx.gradeBand.findUnique({ where: { id, orgId: actor.orgId }, select: { id: true } });
    if (!existing) {
      throw bandNotFound();
    }
    await requireNoOverlap(tx, actor.orgId, body, toApiId(id));
    return toGradeBandResponse(await tx.gradeBand.update({ where: { id }, data: toBandData(body), select: gradeBandSelect }));
  });
};

// Routes keep their grade; they only lose the band's color.
export const deleteGradeBand = async (db: Db, actor: Actor, gradeBandId: string): Promise<void> => {
  const { count } = await db.gradeBand.deleteMany({
    where: { id: requireDbId(gradeBandId, "Grade band not found"), orgId: actor.orgId },
  });
  if (count === 0) {
    throw bandNotFound();
  }
};
