import type { LoginBody, MeResponse, SignupBody } from "@repo/shared";
import { hashPassword, unusedPasswordHash, verifyPassword } from "../auth/password.js";
import { createSession, sessionUserSelect, type SessionUser } from "../auth/sessions.js";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import { recordEvent } from "./audit.js";
import { toApiId } from "./ids.js";

export const toMeResponse = (user: SessionUser): MeResponse => ({
  userId: toApiId(user.id),
  name: user.name,
  surname: user.surname,
  email: user.email,
  role: user.role,
  org: { id: toApiId(user.org.id), name: user.org.name },
});

export type LoginResult = { me: MeResponse; token: string; expiresAt: Date };

// One answer for every failure, so a caller cannot tell a wrong email from a
// wrong password or from a user who may not log in.
const invalidCredentials = () => new AppError("UNAUTHORIZED", 401, "Email or password is wrong");

export const login = async (db: Db, body: Pick<LoginBody, "email" | "password">, now: Date): Promise<LoginResult> => {
  const user = await db.user.findFirst({
    where: { email: body.email, deletedAt: null, login: { isNot: null } },
    select: { ...sessionUserSelect, login: { select: { passwordHash: true } } },
  });

  const valid = await verifyPassword(body.password, user?.login?.passwordHash ?? unusedPasswordHash);
  if (!user || !valid) {
    throw invalidCredentials();
  }

  const { token, expiresAt } = await createSession(db, user.id, now);
  return { me: toMeResponse(user), token, expiresAt };
};

// A climber account from the gym's signup link, logged in right away. A taken
// email gets the same answer as a wrong code, so the form cannot be used to
// find out who has an account.
export const signup = async (db: Db, body: Omit<SignupBody, "transport">, now: Date): Promise<LoginResult> => {
  const org = await db.org.findUnique({ where: { joinCode: body.joinCode }, select: { id: true } });
  const taken = (await db.user.count({ where: { email: body.email, deletedAt: null } })) > 0;
  if (!org || taken) {
    throw new AppError("SIGNUP_REFUSED", 400, "Check the signup link, or log in if you already have an account");
  }

  const passwordHash = await hashPassword(body.password);
  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        orgId: org.id,
        name: body.name,
        surname: body.surname,
        email: body.email,
        role: "climber",
        login: { create: { passwordHash } },
      },
      select: sessionUserSelect,
    });
    await recordEvent(tx, { orgId: org.id, userId: created.id }, { action: "user_created", userId: created.id });
    return created;
  });

  const { token, expiresAt } = await createSession(db, user.id, now);
  return { me: toMeResponse(user), token, expiresAt };
};
