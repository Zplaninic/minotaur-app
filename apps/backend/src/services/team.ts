import type {
  AddTeamMemberBody,
  ListTeamResponse,
  SetUserPasswordBody,
  TeamMemberResponse,
  UpdateTeamMemberBody,
} from "@repo/shared";
import { isStaffRole, STAFF_ROLES } from "@repo/shared/auth";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Actor } from "./audit.js";
import { requireDbId, toApiId } from "./ids.js";
import { createUser, createUserForMember, setUserPassword, setUserRole } from "./users.js";

const NOT_FOUND = "Team member not found";

const teamMemberSelect = { id: true, name: true, surname: true, email: true, role: true } as const;

const teamWhere = (orgId: number) => ({ orgId, deletedAt: null, role: { in: [...STAFF_ROLES] } });

export const listTeam = async (db: Db, orgId: number): Promise<ListTeamResponse> => {
  const users = await db.user.findMany({
    where: teamWhere(orgId),
    select: teamMemberSelect,
    orderBy: [{ surname: "asc" }, { name: "asc" }, { id: "asc" }],
  });
  return {
    items: users.flatMap((user) => (isStaffRole(user.role) ? [{ ...user, id: toApiId(user.id), role: user.role }] : [])),
  };
};

const getTeamMember = async (db: Db, orgId: number, userId: number): Promise<TeamMemberResponse> => {
  const user = await db.user.findFirst({ where: { ...teamWhere(orgId), id: userId }, select: teamMemberSelect });
  if (!user || !isStaffRole(user.role)) {
    throw new AppError("NOT_FOUND", 404, NOT_FOUND);
  }
  return { ...user, id: toApiId(user.id), role: user.role };
};

// Admins keep their own access: someone else has to change or remove it, so
// a club always has an admin left.
const refuseSelf = (actor: Actor, userId: number): void => {
  if (userId === actor.userId) {
    throw new AppError("FORBIDDEN", 403, "You cannot change your own access");
  }
};

// today is YYYY-MM-DD at the gym.
export const addTeamMember = async (
  db: Db,
  actor: Actor,
  body: AddTeamMemberBody,
  today: string,
): Promise<TeamMemberResponse> => {
  switch (body.kind) {
    case "new": {
      const { name, surname, email, role, password } = body;
      const userId = await createUser(db, actor, { name, surname, email }, role, password);
      return getTeamMember(db, actor.orgId, userId);
    }
    case "existing": {
      const memberId = requireDbId(body.memberId, "Member not found");
      const userId = await createUserForMember(db, actor, memberId, body.role, body.password, today);
      return getTeamMember(db, actor.orgId, userId);
    }
    case "climber": {
      const userId = requireDbId(body.userId, "Climber not found");
      const climber = await db.user.count({ where: { id: userId, orgId: actor.orgId, deletedAt: null, role: "climber" } });
      if (climber === 0) {
        throw new AppError("NOT_FOUND", 404, "Climber not found");
      }
      await setUserRole(db, actor, userId, body.role, today);
      return getTeamMember(db, actor.orgId, userId);
    }
  }
};

export const updateTeamMember = async (
  db: Db,
  actor: Actor,
  id: string,
  body: UpdateTeamMemberBody,
  today: string,
): Promise<TeamMemberResponse> => {
  const userId = requireDbId(id, NOT_FOUND);
  refuseSelf(actor, userId);
  await getTeamMember(db, actor.orgId, userId);
  await setUserRole(db, actor, userId, body.role, today);
  return getTeamMember(db, actor.orgId, userId);
};

// Admins may set their own password too; it ends their sessions like anyone's.
export const setTeamMemberPassword = async (db: Db, actor: Actor, id: string, body: SetUserPasswordBody): Promise<void> => {
  const userId = requireDbId(id, NOT_FOUND);
  await getTeamMember(db, actor.orgId, userId);
  await setUserPassword(db, actor, userId, body.password);
};

// The user stays, as a climber: they keep their account and their logs.
export const removeTeamMember = async (db: Db, actor: Actor, id: string, today: string): Promise<void> => {
  const userId = requireDbId(id, NOT_FOUND);
  refuseSelf(actor, userId);
  await getTeamMember(db, actor.orgId, userId);
  await setUserRole(db, actor, userId, "climber", today);
};
