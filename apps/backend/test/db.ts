import type { UserRole } from "@repo/shared";
import { hashPassword } from "../src/auth/password.js";
import { createSession, SESSION_COOKIE } from "../src/auth/sessions.js";
import { config } from "../src/config.js";
import type { Db } from "../src/db/client.js";
import { newJoinCode } from "../src/services/orgs.js";

// Empties every table, children first. Only ever runs against the test database.
export const resetDb = async (db: Db): Promise<void> => {
  await db.$transaction([
    db.auditEvent.deleteMany(),
    db.routeLog.deleteMany(),
    db.routeHold.deleteMany(),
    db.route.deleteMany(),
    db.gradeBand.deleteMany(),
    db.enrollmentChild.deleteMany(),
    db.enrollmentRequest.deleteMany(),
    db.attendance.deleteMany(),
    db.trainingSession.deleteMany(),
    db.groupMonthMember.deleteMany(),
    db.memberMonth.deleteMany(),
    db.groupMember.deleteMany(),
    db.group.deleteMany(),
    db.session.deleteMany(),
    db.login.deleteMany(),
    db.user.deleteMany(),
    db.memberGuardian.deleteMany(),
    db.member.deleteMany(),
    db.guardian.deleteMany(),
    db.subscription.deleteMany(),
    db.discount.deleteMany(),
    db.org.deleteMany(),
  ]);
};

export const createOrg = async (db: Db, name = "SPK Minotaur"): Promise<string> => {
  const org = await db.org.create({
    data: { name, contactName: "Contact", email: "org@example.com", joinCode: newJoinCode() },
    select: { id: true },
  });
  return String(org.id);
};

export const createGuardian = async (db: Db, orgId: string, name = "Iva", surname = "Horvat"): Promise<string> => {
  const guardian = await db.guardian.create({
    data: { orgId: Number(orgId), name, surname },
    select: { id: true },
  });
  return String(guardian.id);
};

export const TEST_PASSWORD = "correct horse battery";

// A club member without an account.
export const createClubMember = async (
  db: Db,
  orgId: string,
  email = "member@example.com",
): Promise<{ memberId: number; email: string }> => {
  const member = await db.member.create({
    data: { orgId: Number(orgId), name: "Test", surname: "Member", birthday: new Date("2014-01-01T00:00:00.000Z"), email },
    select: { id: true },
  });
  return { memberId: member.id, email };
};

// A user with a password and no club member, like a climber who signed up.
export const createUser = async (
  db: Db,
  orgId: string,
  role: UserRole,
  email = `${role}@example.com`,
): Promise<{ userId: number; email: string }> => {
  const user = await db.user.create({
    data: {
      orgId: Number(orgId),
      name: "Test",
      surname: role,
      email,
      role,
      login: { create: { passwordHash: await hashPassword(TEST_PASSWORD) } },
    },
    select: { id: true },
  });
  return { userId: user.id, email };
};

// A club member with an account and a password.
export const createLoginMember = async (
  db: Db,
  orgId: string,
  role: UserRole,
  email = `${role}@example.com`,
): Promise<{ memberId: number; userId: number; email: string }> => {
  const member = await db.member.create({
    data: {
      orgId: Number(orgId),
      name: "Test",
      surname: role,
      birthday: new Date("1990-01-01T00:00:00.000Z"),
      email,
      user: {
        create: {
          orgId: Number(orgId),
          name: "Test",
          surname: role,
          email,
          role,
          login: { create: { passwordHash: await hashPassword(TEST_PASSWORD) } },
        },
      },
    },
    select: { id: true, user: { select: { id: true } } },
  });
  if (!member.user) {
    throw new Error("The user was not created with the member");
  }
  return { memberId: member.id, userId: member.user.id, email };
};

export type AuthHeaders = { cookie: string; origin: string };

// Request headers of a user logged in to the web app, without going through
// the rate-limited login route.
export const authHeaders = async (db: Db, userId: number): Promise<AuthHeaders> => {
  const { token } = await createSession(db, userId, new Date());
  return { cookie: `${SESSION_COOKIE}=${token}`, origin: config.WEB_ORIGIN };
};

export const LOGGED_OUT: AuthHeaders = { cookie: "", origin: config.WEB_ORIGIN };

export const loggedInAs = async (db: Db, orgId: string, role: UserRole) => {
  const { userId } = await createLoginMember(db, orgId, role);
  return authHeaders(db, userId);
};
