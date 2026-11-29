import type {
  AddTeamMemberBody,
  ListTeamResponse,
  SetTeamMemberPasswordBody,
  TeamMemberResponse,
  UpdateTeamMemberBody,
} from "@repo/shared";
import { isLoginRole, LOGIN_ROLES } from "@repo/shared/auth";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Actor } from "./audit.js";
import { requireDbId, toApiId } from "./ids.js";
import {
  createLoginForMember,
  createMemberWithLogin,
  removeLogin,
  setLoginPassword,
  setMemberRole,
} from "./logins.js";

const NOT_FOUND = "Team member not found";

const teamMemberSelect = { id: true, name: true, surname: true, email: true, role: true } as const;

const teamWhere = (orgId: number) => ({ orgId, deletedAt: null, role: { in: [...LOGIN_ROLES] } });

export const listTeam = async (db: Db, orgId: number): Promise<ListTeamResponse> => {
  const members = await db.member.findMany({
    where: teamWhere(orgId),
    select: teamMemberSelect,
    orderBy: [{ surname: "asc" }, { name: "asc" }, { id: "asc" }],
  });
  return {
    items: members.flatMap((member) =>
      isLoginRole(member.role) ? [{ ...member, id: toApiId(member.id), role: member.role }] : [],
    ),
  };
};

const getTeamMember = async (db: Db, orgId: number, memberId: number): Promise<TeamMemberResponse> => {
  const member = await db.member.findFirst({ where: { ...teamWhere(orgId), id: memberId }, select: teamMemberSelect });
  if (!member || !isLoginRole(member.role)) {
    throw new AppError("NOT_FOUND", 404, NOT_FOUND);
  }
  return { ...member, id: toApiId(member.id), role: member.role };
};

// Admins keep their own access: someone else has to change or remove it, so
// a club always has an admin left.
const refuseSelf = (actor: Actor, memberId: number): void => {
  if (memberId === actor.memberId) {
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
  if (body.kind === "new") {
    const { name, surname, email, role, password } = body;
    const memberId = await createMemberWithLogin(db, actor, { name, surname, email }, role, password);
    return getTeamMember(db, actor.orgId, memberId);
  }
  const memberId = requireDbId(body.memberId, "Member not found");
  refuseSelf(actor, memberId);
  const onTeam = await db.member.count({ where: { ...teamWhere(actor.orgId), id: memberId } });
  if (onTeam > 0) {
    throw new AppError("CONFLICT", 409, "The member is already on the team");
  }
  await createLoginForMember(db, actor, memberId, body.role, body.password, today);
  return getTeamMember(db, actor.orgId, memberId);
};

export const updateTeamMember = async (
  db: Db,
  actor: Actor,
  id: string,
  body: UpdateTeamMemberBody,
  today: string,
): Promise<TeamMemberResponse> => {
  const memberId = requireDbId(id, NOT_FOUND);
  refuseSelf(actor, memberId);
  await getTeamMember(db, actor.orgId, memberId);
  await setMemberRole(db, actor, memberId, body.role, today);
  return getTeamMember(db, actor.orgId, memberId);
};

// Admins may set their own password too; it ends their sessions like anyone's.
export const setTeamMemberPassword = async (
  db: Db,
  actor: Actor,
  id: string,
  body: SetTeamMemberPasswordBody,
): Promise<void> => {
  const memberId = requireDbId(id, NOT_FOUND);
  await getTeamMember(db, actor.orgId, memberId);
  await setLoginPassword(db, actor, memberId, body.password);
};

export const removeTeamMember = async (db: Db, actor: Actor, id: string, today: string): Promise<void> => {
  const memberId = requireDbId(id, NOT_FOUND);
  refuseSelf(actor, memberId);
  await getTeamMember(db, actor.orgId, memberId);
  await removeLogin(db, actor, memberId, today);
};
