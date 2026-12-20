import { errorResponse, meResponse } from "@repo/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { authHeaders, createLoginMember, createOrg, resetDb, TEST_PASSWORD } from "../../test/db.js";
import { buildServer } from "../server.js";
import { login } from "../services/auth.js";

const NEW_PASSWORD = "a brand new password";

// The password route allows 5 attempts per minute per IP, so each test builds
// its own server and stays under that unless it tests the limit.
let app: FastifyInstance;
let memberId: number;
let headers: { authorization: string };

beforeAll(async () => {
  app = await buildServer();
  await app.ready();
});

beforeEach(async () => {
  await resetDb(app.db);
  const orgId = await createOrg(app.db);
  memberId = (await createLoginMember(app.db, orgId, "trainer")).memberId;
  headers = await authHeaders(app.db, memberId);
  await app.close();
  app = await buildServer();
});

afterAll(async () => {
  await app.close();
});

const putPassword = (payload: object, requestHeaders: Record<string, string> = headers) =>
  app.inject({ method: "PUT", url: "/me/password", payload, headers: requestHeaders });

const errorCode = (response: { json: () => unknown }) => errorResponse.parse(response.json()).code;

const canLogIn = (password: string): Promise<boolean> =>
  login(app.db, { email: "trainer@example.com", password }, new Date()).then(
    () => true,
    () => false,
  );

describe("GET /me", () => {
  it("answers the logged-in member", async () => {
    const response = await app.inject({ method: "GET", url: "/me", headers });
    expect(response.statusCode).toBe(200);
    expect(meResponse.parse(response.json()).memberId).toBe(String(memberId));
  });
});

describe("PUT /me/password", () => {
  it("changes the password, keeps this session and ends the others", async () => {
    const otherDevice = await authHeaders(app.db, memberId);

    const response = await putPassword({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD });

    expect(response.statusCode).toBe(204);
    expect(await canLogIn(NEW_PASSWORD)).toBe(true);
    expect(await canLogIn(TEST_PASSWORD)).toBe(false);
    expect((await app.inject({ method: "GET", url: "/me", headers })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/me", headers: otherDevice })).statusCode).toBe(401);
    expect(await app.db.auditEvent.count({ where: { action: "login_password_set", actorId: memberId } })).toBe(1);
  });

  it("refuses a wrong current password with a validation error, keeping the old one", async () => {
    const response = await putPassword({ currentPassword: "not my password", newPassword: NEW_PASSWORD });

    expect(response.statusCode).toBe(400);
    expect(errorCode(response)).toBe("VALIDATION_ERROR");
    expect(await canLogIn(TEST_PASSWORD)).toBe(true);
  });

  it.each([
    ["a short new password", { currentPassword: TEST_PASSWORD, newPassword: "short" }],
    ["no current password", { currentPassword: "", newPassword: NEW_PASSWORD }],
    ["a missing field", { newPassword: NEW_PASSWORD }],
  ])("rejects %s", async (_case, payload) => {
    const response = await putPassword(payload);
    expect(response.statusCode).toBe(400);
    expect(errorCode(response)).toBe("VALIDATION_ERROR");
    expect(await canLogIn(TEST_PASSWORD)).toBe(true);
  });

  it("answers UNAUTHORIZED without a session, before looking at the body", async () => {
    const response = await putPassword({}, {});
    expect(response.statusCode).toBe(401);
    expect(errorCode(response)).toBe("UNAUTHORIZED");
  });

  it("answers RATE_LIMITED after 5 attempts in a minute", async () => {
    const payload = { currentPassword: "not my password", newPassword: NEW_PASSWORD };
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await putPassword(payload)).statusCode).toBe(400);
    }
    const response = await putPassword(payload);
    expect(response.statusCode).toBe(429);
    expect(errorCode(response)).toBe("RATE_LIMITED");
  });
});
