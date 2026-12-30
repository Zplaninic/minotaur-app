import { errorResponse, loginResponse } from "@repo/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { authHeaders, createClubMember, createLoginMember, createOrg, createUser, resetDb, TEST_PASSWORD } from "../../test/db.js";
import { config } from "../config.js";
import { buildServer } from "../server.js";
import { systemActor } from "../services/audit.js";
import { archiveUser } from "../services/users.js";

// The login route allows 5 attempts per minute per IP, so each test builds
// its own server and stays under that unless it tests the limit.
let app: FastifyInstance;
let orgId: string;

beforeAll(async () => {
  app = await buildServer();
  await app.ready();
});

beforeEach(async () => {
  await resetDb(app.db);
  orgId = await createOrg(app.db);
  await app.close();
  app = await buildServer();
});

afterAll(async () => {
  await app.close();
});

const login = (payload: object) => app.inject({ method: "POST", url: "/auth/login", payload });

const sessionCookie = (setCookie: string | string[] | undefined): string | undefined =>
  [setCookie ?? []].flat().find((cookie) => cookie.startsWith("session="));

describe("POST /auth/login", () => {
  it("logs an admin in with a cookie and returns them", async () => {
    await createLoginMember(app.db, orgId, "admin", "admin@example.com");
    const response = await login({ email: "Admin@Example.com", password: TEST_PASSWORD });
    expect(response.statusCode).toBe(200);
    expect(loginResponse.parse(response.json())).toEqual({
      me: expect.objectContaining({ email: "admin@example.com", role: "admin" }),
    });
    const cookie = sessionCookie(response.headers["set-cookie"]);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
  });

  it("sends the session only in the cookie, and accepts it nowhere else", async () => {
    await createLoginMember(app.db, orgId, "trainer");
    const response = await login({ email: "trainer@example.com", password: TEST_PASSWORD, transport: "token" });
    expect(response.statusCode).toBe(200);
    expect(Object.keys(response.json() as object)).toEqual(["me"]);
    const token = sessionCookie(response.headers["set-cookie"])?.split(";")[0]?.replace("session=", "") ?? "";
    expect(token).not.toBe("");

    const me = await app.inject({ method: "GET", url: "/me", headers: { authorization: `Bearer ${token}` } });
    expect(me.statusCode).toBe(401);
  });

  it.each([
    ["a wrong password", { email: "admin@example.com", password: "wrong password!" }],
    ["an unknown email", { email: "nobody@example.com", password: TEST_PASSWORD }],
  ])("answers the same UNAUTHORIZED for %s", async (_label, payload) => {
    await createLoginMember(app.db, orgId, "admin", "admin@example.com");
    const response = await login(payload);
    expect(response.statusCode).toBe(401);
    expect(errorResponse.parse(response.json())).toEqual({
      code: "UNAUTHORIZED",
      message: "Email or password is wrong",
    });
  });

  it("logs a climber in", async () => {
    await createUser(app.db, orgId, "climber");
    const response = await login({ email: "climber@example.com", password: TEST_PASSWORD });
    expect(response.statusCode).toBe(200);
    expect(loginResponse.parse(response.json()).me.role).toBe("climber");
  });

  it("refuses an archived user even with the right password", async () => {
    const { userId } = await createUser(app.db, orgId, "climber");
    await app.db.user.update({ where: { id: userId }, data: { deletedAt: new Date() } });
    const response = await login({ email: "climber@example.com", password: TEST_PASSWORD });
    expect(response.statusCode).toBe(401);
  });

  it("does not log in with a club member's email that has no account", async () => {
    await createClubMember(app.db, orgId, "kid@example.com");
    const response = await login({ email: "kid@example.com", password: TEST_PASSWORD });
    expect(response.statusCode).toBe(401);
  });

  it("rejects an invalid body", async () => {
    const response = await login({ email: "not an email", password: "" });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("answers RATE_LIMITED after 5 attempts in a minute", async () => {
    const payload = { email: "nobody@example.com", password: "wrong password!" };
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await login(payload)).statusCode).toBe(401);
    }
    const response = await login(payload);
    expect(response.statusCode).toBe(429);
    expect(errorResponse.parse(response.json()).code).toBe("RATE_LIMITED");
  });
});

describe("POST /auth/signup", () => {
  const signup = (payload: Record<string, unknown>) => app.inject({ method: "POST", url: "/auth/signup", payload });

  const joinCode = async (): Promise<string> =>
    (await app.db.org.findUniqueOrThrow({ where: { id: Number(orgId) }, select: { joinCode: true } })).joinCode;

  const details = { name: "Ana", surname: "Horvat", email: "Ana@Example.com", password: "a long enough password" };

  it("creates a climber in the org of the code and logs them in", async () => {
    const code = await joinCode();
    const response = await signup({ ...details, joinCode: code.toLowerCase() });
    expect(response.statusCode).toBe(201);
    expect(loginResponse.parse(response.json()).me).toMatchObject({
      name: "Ana",
      email: "ana@example.com",
      role: "climber",
      org: { id: orgId },
    });
    expect(sessionCookie(response.headers["set-cookie"])).toMatch(/HttpOnly/);
    expect(await app.db.user.findFirst({ where: { email: "ana@example.com" } })).toMatchObject({
      orgId: Number(orgId),
      memberId: null,
      role: "climber",
    });
    expect(await app.db.auditEvent.count({ where: { action: "user_created" } })).toBe(1);

    const again = await login({ email: "ana@example.com", password: details.password });
    expect(again.statusCode).toBe(200);
  });

  it("does not link the climber to a club member with the same email", async () => {
    const { memberId } = await createClubMember(app.db, orgId, "ana@example.com");
    expect((await signup({ ...details, joinCode: await joinCode() })).statusCode).toBe(201);
    expect(await app.db.user.findFirst({ where: { email: "ana@example.com" }, select: { memberId: true } })).toEqual({
      memberId: null,
    });
    expect(await app.db.member.findUniqueOrThrow({ where: { id: memberId }, select: { deletedAt: true } })).toEqual({
      deletedAt: null,
    });
  });

  it.each([
    ["an unknown code", async () => ({ ...details, joinCode: "NOPE2345" })],
    ["an email that already has an account", async () => {
      await createUser(app.db, orgId, "trainer", "ana@example.com");
      return { ...details, joinCode: await joinCode() };
    }],
  ])("answers the same SIGNUP_REFUSED for %s and creates nothing", async (_label, payload) => {
    const body = await payload();
    const before = await app.db.user.count();
    const response = await signup(body);
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("SIGNUP_REFUSED");
    expect(await app.db.user.count()).toBe(before);
  });

  it("rejects an invalid body", async () => {
    const response = await signup({ ...details, joinCode: await joinCode(), password: "short" });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("answers RATE_LIMITED after 50 attempts in an hour", async () => {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      expect((await signup({ ...details, joinCode: "NOPE2345" })).statusCode).toBe(400);
    }
    expect((await signup({ ...details, joinCode: "NOPE2345" })).statusCode).toBe(429);
  });
});

describe("sessions", () => {
  it("accepts the session cookie and checks where data-changing requests come from", async () => {
    await createLoginMember(app.db, orgId, "admin", "admin@example.com");
    const loggedIn = await login({ email: "admin@example.com", password: TEST_PASSWORD });
    const cookie = sessionCookie(loggedIn.headers["set-cookie"])?.split(";")[0] ?? "";

    const me = await app.inject({ method: "GET", url: "/me", headers: { cookie } });
    expect(me.statusCode).toBe(200);

    const foreign = await app.inject({
      method: "POST",
      url: "/auth/logout",
      headers: { cookie, origin: "https://evil.example" },
    });
    expect(foreign.statusCode).toBe(403);

    const own = await app.inject({ method: "POST", url: "/auth/logout", headers: { cookie, origin: config.WEB_ORIGIN } });
    expect(own.statusCode).toBe(204);
    expect((await app.inject({ method: "GET", url: "/me", headers: { cookie } })).statusCode).toBe(401);
  });

  it("locks a user out on the next request when their account is archived", async () => {
    const { userId } = await createLoginMember(app.db, orgId, "trainer");
    const headers = await authHeaders(app.db, userId);
    expect((await app.inject({ method: "GET", url: "/members", headers })).statusCode).toBe(200);

    await archiveUser(app.db, systemActor(Number(orgId)), userId, new Date());
    expect((await app.inject({ method: "GET", url: "/members", headers })).statusCode).toBe(401);
  });

  it("applies a role change on the next request", async () => {
    const { userId } = await createLoginMember(app.db, orgId, "trainer");
    const headers = await authHeaders(app.db, userId);
    await app.db.user.update({ where: { id: userId }, data: { role: "climber" } });
    expect((await app.inject({ method: "GET", url: "/members", headers })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/routes", headers })).statusCode).toBe(200);
  });

  it("rejects an expired session", async () => {
    const { userId } = await createLoginMember(app.db, orgId, "admin");
    const headers = await authHeaders(app.db, userId);
    await app.db.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await app.inject({ method: "GET", url: "/me", headers })).statusCode).toBe(401);
    expect(await app.db.session.count()).toBe(0);
  });
});

describe("GET /me", () => {
  it("answers UNAUTHORIZED without a session", async () => {
    const response = await app.inject({ method: "GET", url: "/me" });
    expect(response.statusCode).toBe(401);
    expect(errorResponse.parse(response.json()).code).toBe("UNAUTHORIZED");
  });
});
