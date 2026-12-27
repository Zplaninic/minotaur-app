import {
  email as emailSchema,
  GROUP_OWNER_ROLE,
  newPassword,
  personName,
  type ChangePasswordBody,
  type UserRole,
} from "@repo/shared";
import { isStaffRole } from "@repo/shared/auth";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { deleteOtherSessions, deleteUserSessions } from "../auth/sessions.js";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { recordEvent, type Actor } from "./audit.js";
import { leaveGroups } from "./groups.js";

// Accounts: creating them, their passwords, roles and member links. Used by
// the team and climber routes and by the backend commands.

export type NewUser = {
  name: string;
  surname: string;
  email: string;
};

const USER_NOT_FOUND = "User not found";

const validPassword = (password: string): string => {
  const result = newPassword.safeParse(password);
  if (!result.success) {
    throw new AppError("VALIDATION_ERROR", 400, "The password must be 12 to 128 characters long");
  }
  return result.data;
};

const findActiveUser = async (tx: Prisma.TransactionClient, actor: Actor, userId: number) => {
  const user = await tx.user.findUnique({
    where: { id: userId, orgId: actor.orgId, deletedAt: null },
    select: { id: true, role: true, memberId: true },
  });
  if (!user) {
    throw new AppError("NOT_FOUND", 404, USER_NOT_FOUND);
  }
  return user;
};

// Members who join the team stop training in groups. today is YYYY-MM-DD at the gym.
const leaveGroupsIfStaff = async (
  tx: Prisma.TransactionClient,
  role: UserRole,
  memberId: number | null,
  today: string,
): Promise<void> => {
  if (isStaffRole(role) && memberId !== null) {
    await leaveGroups(tx, memberId, today);
  }
};

// Members may have no surname, accounts always do.
const surnameRequired = (): AppError =>
  new AppError("VALIDATION_ERROR", 400, "The member has no surname, which an account needs");

// An account for an existing member, who logs in with the member's email.
// Returns the user's id. today is YYYY-MM-DD at the gym.
export const createUserForMember = async (
  db: Db,
  actor: Actor,
  memberId: number,
  role: UserRole,
  password: string,
  today: string,
): Promise<number> => {
  const passwordHash = await hashPassword(validPassword(password));
  return db.$transaction(async (tx) => {
    const member = await tx.member.findUnique({
      where: { id: memberId, orgId: actor.orgId, deletedAt: null },
      select: { name: true, surname: true, email: true, user: { select: { id: true } } },
    });
    if (!member) {
      throw new AppError("NOT_FOUND", 404, "Member not found");
    }
    if (member.user) {
      throw new AppError("CONFLICT", 409, "The member already has an account");
    }
    if (!member.email) {
      throw new AppError("VALIDATION_ERROR", 400, "The member has no email, which is needed to log in");
    }
    if (member.surname === null) {
      throw surnameRequired();
    }
    const user = await tx.user.create({
      data: {
        orgId: actor.orgId,
        memberId,
        name: member.name,
        surname: member.surname,
        // Login looks emails up lowercase; older member rows may not be.
        email: member.email.toLowerCase(),
        role,
        login: { create: { passwordHash } },
      },
      select: { id: true },
    });
    await leaveGroupsIfStaff(tx, role, memberId, today);
    await recordEvent(tx, actor, {
      action: "user_created",
      userId: user.id,
      memberId,
      changes: { role: { from: null, to: role }, password: { changed: true } },
    });
    return user.id;
  });
};

// An account for someone who is not a club member, such as the first admin.
// Returns the user's id.
export const createUser = async (
  db: Db,
  actor: Actor,
  input: NewUser,
  role: UserRole,
  password: string,
): Promise<number> => {
  const passwordHash = await hashPassword(validPassword(password));
  return db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        orgId: actor.orgId,
        name: personName.parse(input.name),
        surname: personName.parse(input.surname),
        email: emailSchema.parse(input.email),
        role,
        login: { create: { passwordHash } },
      },
      select: { id: true },
    });
    await recordEvent(tx, actor, {
      action: "user_created",
      userId: user.id,
      changes: { role: { from: null, to: role }, password: { changed: true } },
    });
    return user.id;
  });
};

// A linked member was edited: their account takes what changed of the name,
// surname and email. Only what changed, so editing a member's phone never
// moves a climber off the email they signed up with. A removed email leaves
// the account's, because it is their login name. An email another account
// logs in with is refused, and so is removing the surname.
export const syncUserFromMember = async (
  tx: Prisma.TransactionClient,
  memberId: number,
  changed: { name?: string; surname?: string | null; email?: string | null },
): Promise<void> => {
  const user = await tx.user.findFirst({ where: { memberId, deletedAt: null }, select: { id: true, email: true } });
  if (!user) {
    return;
  }
  if (changed.surname === null) {
    throw surnameRequired();
  }
  // Login looks emails up lowercase.
  const email = changed.email?.toLowerCase() ?? user.email;
  if (email !== user.email && (await tx.user.count({ where: { email, deletedAt: null, id: { not: user.id } } })) > 0) {
    throw new AppError("EMAIL_TAKEN", 409, "Another account already logs in with this email");
  }
  await tx.user.update({
    where: { id: user.id },
    data: {
      ...(changed.name === undefined ? {} : { name: changed.name }),
      ...(changed.surname === undefined ? {} : { surname: changed.surname }),
      email,
    },
  });
};

// A new password ends every session, so a leaked password stops working everywhere.
export const setUserPassword = async (db: Db, actor: Actor, userId: number, password: string): Promise<void> => {
  const passwordHash = await hashPassword(validPassword(password));
  await db.$transaction(async (tx) => {
    await findActiveUser(tx, actor, userId);
    await tx.login.upsert({ where: { userId }, create: { userId, passwordHash }, update: { passwordHash } });
    await deleteUserSessions(tx, userId);
    await recordEvent(tx, actor, { action: "user_password_set", userId, changes: { password: { changed: true } } });
  });
};

// The logged-in user changes their own password. Their other sessions end;
// the one behind keepToken stays, so they stay logged in where they are.
// A wrong current password is a 400, not a 401: the apps treat a 401 as
// logged out.
export const changeOwnPassword = async (
  db: Db,
  actor: Actor,
  keepToken: string,
  body: ChangePasswordBody,
): Promise<void> => {
  const { userId } = actor;
  // Only a logged-in user has a password of their own; system actors do not.
  if (userId === null) {
    throw new AppError("UNAUTHORIZED", 401, "Log in first");
  }
  const login = await db.login.findFirst({
    where: { userId, user: { orgId: actor.orgId } },
    select: { passwordHash: true },
  });
  if (!login || !(await verifyPassword(body.currentPassword, login.passwordHash))) {
    throw new AppError("VALIDATION_ERROR", 400, "The current password is wrong");
  }
  const passwordHash = await hashPassword(validPassword(body.newPassword));
  await db.$transaction(async (tx) => {
    await tx.login.update({ where: { userId }, data: { passwordHash } });
    await deleteOtherSessions(tx, userId, keepToken);
    await recordEvent(tx, actor, { action: "user_password_set", userId, changes: { password: { changed: true } } });
  });
};

// A group's owner must stay a trainer.
const refuseIfOwnsGroups = async (tx: Prisma.TransactionClient, userId: number): Promise<void> => {
  if ((await tx.group.count({ where: { ownerId: userId, deletedAt: null } })) > 0) {
    throw new AppError("CONFLICT", 409, "The user owns groups; give them to another trainer first");
  }
};

// The team does not train in groups, so a linked member who joins it leaves
// theirs. today is YYYY-MM-DD at the gym.
const changeUserRole = async (
  tx: Prisma.TransactionClient,
  actor: Actor,
  userId: number,
  role: UserRole,
  today: string,
): Promise<void> => {
  const user = await findActiveUser(tx, actor, userId);
  if (role !== GROUP_OWNER_ROLE) {
    await refuseIfOwnsGroups(tx, userId);
  }
  await tx.user.update({ where: { id: userId }, data: { role } });
  await leaveGroupsIfStaff(tx, role, user.memberId, today);
  if (user.role !== role) {
    await recordEvent(tx, actor, { action: "user_role_changed", userId, changes: { role: { from: user.role, to: role } } });
  }
};

export const setUserRole = async (db: Db, actor: Actor, userId: number, role: UserRole, today: string): Promise<void> => {
  await db.$transaction((tx) => changeUserRole(tx, actor, userId, role, today));
};

// The user can no longer log in, and their email is free for a new account.
// Their logs and history stay.
export const archiveUser = async (db: Db, actor: Actor, userId: number, now: Date): Promise<void> => {
  await db.$transaction(async (tx) => {
    const user = await findActiveUser(tx, actor, userId);
    await refuseIfOwnsGroups(tx, userId);
    // The member link goes too: a member has at most one account, archived
    // ones included, so a kept link would block them from ever getting a new one.
    await tx.user.update({ where: { id: userId }, data: { deletedAt: now, memberId: null } });
    await deleteUserSessions(tx, userId);
    await recordEvent(tx, actor, {
      action: "user_archived",
      userId,
      ...(user.memberId === null
        ? {}
        : { memberId: user.memberId, changes: { member: { from: user.memberId, to: null } } }),
    });
  });
};

// Links the user to a club member, or unlinks them with null. A member has at
// most one user.
export const linkUserMember = async (
  db: Db,
  actor: Actor,
  userId: number,
  memberId: number | null,
): Promise<void> => {
  await db.$transaction(async (tx) => {
    const user = await findActiveUser(tx, actor, userId);
    if (user.memberId === memberId) {
      return;
    }
    if (memberId !== null) {
      const member = await tx.member.findUnique({
        where: { id: memberId, orgId: actor.orgId, deletedAt: null },
        select: { surname: true, user: { select: { id: true } } },
      });
      if (!member) {
        throw new AppError("NOT_FOUND", 404, "Member not found");
      }
      if (member.user) {
        throw new AppError("CONFLICT", 409, "The member already has an account");
      }
      if (member.surname === null) {
        throw surnameRequired();
      }
    }
    await tx.user.update({ where: { id: userId }, data: { memberId } });
    await recordEvent(tx, actor, {
      action: memberId === null ? "user_member_unlinked" : "user_member_linked",
      userId,
      memberId: memberId ?? user.memberId ?? undefined,
      changes: { member: { from: user.memberId, to: memberId } },
    });
  });
};
