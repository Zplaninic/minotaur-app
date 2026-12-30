import type {
  ClimberResponse,
  LinkClimberMemberBody,
  ListArchivedClimbersResponse,
  ListClimbersResponse,
  SetUserPasswordBody,
} from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { eraseAccount } from "./accountErasure.js";
import { recordEvent, type Actor } from "./audit.js";
import { requireDbId, toApiId } from "./ids.js";
import { archiveUser, linkUserMember, setUserPassword } from "./users.js";

const NOT_FOUND = "Climber not found";

const personSelect = { id: true, name: true, surname: true } as const;

const climberSelect = {
  id: true,
  name: true,
  surname: true,
  email: true,
  createdAt: true,
  member: { select: personSelect },
} satisfies Prisma.UserSelect;

type ClimberRow = Prisma.UserGetPayload<{ select: typeof climberSelect }>;
type Person = { id: number; name: string; surname: string | null };

const climberWhere = (orgId: number) => ({ orgId, deletedAt: null, role: "climber" as const });

const toPerson = (person: Person) => ({
  id: toApiId(person.id),
  name: person.name,
  surname: person.surname,
});

// Unlinked members with the climber's email, ignoring case: likely the same
// person, for an admin to check before linking.
const suggestedMembers = async (db: Db, orgId: number, climbers: readonly ClimberRow[]) => {
  const emails = [...new Set(climbers.filter((climber) => climber.member === null).map((climber) => climber.email))];
  if (emails.length === 0) {
    return new Map<string, Person[]>();
  }
  const members = await db.member.findMany({
    where: {
      orgId,
      deletedAt: null,
      user: null,
      OR: emails.map((email) => ({ email: { equals: email, mode: "insensitive" as const } })),
    },
    select: { ...personSelect, email: true },
    orderBy: [{ surname: "asc" }, { name: "asc" }, { id: "asc" }],
  });
  const byEmail = new Map<string, Person[]>();
  for (const { email, ...member } of members) {
    if (email) {
      const key = email.toLowerCase();
      byEmail.set(key, [...(byEmail.get(key) ?? []), member]);
    }
  }
  return byEmail;
};

const toClimberResponse = (
  climber: ClimberRow,
  suggestions: ReadonlyMap<string, Person[]>,
): ClimberResponse => ({
  id: toApiId(climber.id),
  name: climber.name,
  surname: climber.surname,
  email: climber.email,
  member: climber.member ? toPerson(climber.member) : null,
  suggestedMembers: climber.member ? [] : (suggestions.get(climber.email) ?? []).map(toPerson),
  createdAt: climber.createdAt.toISOString(),
});

export const listClimbers = async (db: Db, orgId: number): Promise<ListClimbersResponse> => {
  const climbers = await db.user.findMany({
    where: climberWhere(orgId),
    select: climberSelect,
    orderBy: [{ surname: "asc" }, { name: "asc" }, { id: "asc" }],
  });
  const suggestions = await suggestedMembers(db, orgId, climbers);
  return { items: climbers.map((climber) => toClimberResponse(climber, suggestions)) };
};

const requireClimber = async (db: Db, orgId: number, id: string): Promise<number> => {
  const userId = requireDbId(id, NOT_FOUND);
  if ((await db.user.count({ where: { ...climberWhere(orgId), id: userId } })) === 0) {
    throw new AppError("NOT_FOUND", 404, NOT_FOUND);
  }
  return userId;
};

const getClimber = async (db: Db, orgId: number, userId: number): Promise<ClimberResponse> => {
  const climber = await db.user.findFirst({ where: { ...climberWhere(orgId), id: userId }, select: climberSelect });
  if (!climber) {
    throw new AppError("NOT_FOUND", 404, NOT_FOUND);
  }
  return toClimberResponse(climber, await suggestedMembers(db, orgId, [climber]));
};

export const linkClimberMember = async (
  db: Db,
  actor: Actor,
  id: string,
  body: LinkClimberMemberBody,
): Promise<ClimberResponse> => {
  const userId = await requireClimber(db, actor.orgId, id);
  const memberId = body.memberId === null ? null : requireDbId(body.memberId, "Member not found");
  await linkUserMember(db, actor, userId, memberId);
  return getClimber(db, actor.orgId, userId);
};

export const setClimberPassword = async (db: Db, actor: Actor, id: string, body: SetUserPasswordBody): Promise<void> => {
  const userId = await requireClimber(db, actor.orgId, id);
  await setUserPassword(db, actor, userId, body.password);
};

export const archiveClimber = async (db: Db, actor: Actor, id: string, now: Date): Promise<void> => {
  const userId = await requireClimber(db, actor.orgId, id);
  await archiveUser(db, actor, userId, now);
};

// Archived climbers whose data was not erased yet: an erased one has no name.
const archivedClimberWhere = (orgId: number) => ({
  orgId,
  role: "climber" as const,
  deletedAt: { not: null },
  name: { not: "" },
});

export const listArchivedClimbers = async (db: Db, orgId: number): Promise<ListArchivedClimbersResponse> => {
  const climbers = await db.user.findMany({
    where: archivedClimberWhere(orgId),
    select: { id: true, name: true, surname: true, email: true, deletedAt: true },
    orderBy: [{ surname: "asc" }, { name: "asc" }, { id: "asc" }],
  });
  return {
    items: climbers.flatMap(({ id, deletedAt, ...climber }) =>
      deletedAt === null ? [] : [{ ...climber, id: toApiId(id), archivedAt: deletedAt.toISOString() }],
    ),
  };
};

// Only the account: a club member it was linked to keeps their data.
export const eraseClimber = async (db: Db, actor: Actor, id: string): Promise<void> => {
  const notFound = "Archived climber not found";
  const userId = requireDbId(id, notFound);
  await db.$transaction(async (tx) => {
    if ((await tx.user.count({ where: { ...archivedClimberWhere(actor.orgId), id: userId } })) === 0) {
      throw new AppError("NOT_FOUND", 404, notFound);
    }
    await eraseAccount(tx, userId);
    await recordEvent(tx, actor, { action: "user_erased", userId });
  });
};
