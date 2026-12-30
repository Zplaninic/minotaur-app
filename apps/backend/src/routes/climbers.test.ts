import { errorResponse, climberResponse, joinCodeResponse, listClimbersResponse } from "@repo/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  authHeaders,
  type AuthHeaders,
  createClubMember,
  createLoginMember,
  createOrg,
  createUser,
  resetDb,
  TEST_PASSWORD,
} from "../../test/db.js";
import { buildServer } from "../server.js";
import { login } from "../services/auth.js";

const NEW_PASSWORD = "a brand new password";

let app: FastifyInstance;
let orgId: string;
let admin: AuthHeaders;
let trainer: AuthHeaders;
let climberId: number;

beforeAll(async () => {
  app = await buildServer();
});

beforeEach(async () => {
  await resetDb(app.db);
  orgId = await createOrg(app.db);
  admin = await authHeaders(app.db, (await createLoginMember(app.db, orgId, "admin")).userId);
  trainer = await authHeaders(app.db, (await createLoginMember(app.db, orgId, "trainer")).userId);
  climberId = (await createUser(app.db, orgId, "climber", "ana@example.com")).userId;
});

afterAll(async () => {
  await app.close();
});

type Headers = Record<string, string>;

const list = (headers: Headers = admin) => app.inject({ method: "GET", url: "/climbers", headers });

const link = (id: number | string, memberId: string | null, headers: Headers = admin) =>
  app.inject({ method: "PUT", url: `/climbers/${id}/member`, payload: { memberId }, headers });

const errorCode = (response: { json: () => unknown }) => errorResponse.parse(response.json()).code;

const canLogIn = (email: string, password: string): Promise<boolean> =>
  login(app.db, { email, password }, new Date()).then(
    () => true,
    () => false,
  );

describe("GET /climbers", () => {
  it("lists climbers only, and suggests club members with the same email", async () => {
    const { memberId } = await createClubMember(app.db, orgId, "Ana@Example.com");
    await createClubMember(app.db, orgId, "someone@example.com");
    const response = await list();
    expect(response.statusCode).toBe(200);
    const { items } = listClimbersResponse.parse(response.json());
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: String(climberId),
      email: "ana@example.com",
      member: null,
      suggestedMembers: [{ id: String(memberId) }],
    });
  });

  it("leaves out archived climbers and another club's climbers", async () => {
    await createUser(app.db, await createOrg(app.db, "Other club"), "climber", "other@example.com");
    await app.inject({ method: "DELETE", url: `/climbers/${climberId}`, headers: admin });
    expect(listClimbersResponse.parse((await list()).json()).items).toEqual([]);
  });

  it("answers FORBIDDEN for a trainer", async () => {
    const response = await list(trainer);
    expect(response.statusCode).toBe(403);
    expect(errorCode(response)).toBe("FORBIDDEN");
  });

  it("answers UNAUTHORIZED without a session", async () => {
    expect((await app.inject({ method: "GET", url: "/climbers" })).statusCode).toBe(401);
  });
});

describe("PUT /climbers/:id/member", () => {
  it("links a climber to a club member and unlinks them", async () => {
    const { memberId } = await createClubMember(app.db, orgId);
    const linked = await link(climberId, String(memberId));
    expect(linked.statusCode).toBe(200);
    expect(climberResponse.parse(linked.json()).member).toMatchObject({ id: String(memberId) });

    const unlinked = await link(climberId, null);
    expect(unlinked.statusCode).toBe(200);
    expect(climberResponse.parse(unlinked.json()).member).toBeNull();
  });

  it("answers CONFLICT for a member who already has an account", async () => {
    const { memberId } = await createLoginMember(app.db, orgId, "trainer", "t2@example.com");
    const response = await link(climberId, String(memberId));
    expect(response.statusCode).toBe(409);
    expect(errorCode(response)).toBe("CONFLICT");
  });

  it("answers NOT_FOUND for a member of another club", async () => {
    const { memberId } = await createClubMember(app.db, await createOrg(app.db, "Other club"));
    expect((await link(climberId, String(memberId))).statusCode).toBe(404);
  });

  it("rejects a body without memberId", async () => {
    const response = await app.inject({ method: "PUT", url: `/climbers/${climberId}/member`, payload: {}, headers: admin });
    expect(response.statusCode).toBe(400);
    expect(errorCode(response)).toBe("VALIDATION_ERROR");
  });

  it("answers FORBIDDEN for a trainer", async () => {
    const { memberId } = await createClubMember(app.db, orgId);
    expect((await link(climberId, String(memberId), trainer)).statusCode).toBe(403);
  });
});

describe("PUT /climbers/:id/password", () => {
  const putPassword = (id: number | string, payload: object) =>
    app.inject({ method: "PUT", url: `/climbers/${id}/password`, payload, headers: admin });

  it("sets a temporary password", async () => {
    expect((await putPassword(climberId, { password: NEW_PASSWORD })).statusCode).toBe(204);
    expect(await canLogIn("ana@example.com", NEW_PASSWORD)).toBe(true);
    expect(await canLogIn("ana@example.com", TEST_PASSWORD)).toBe(false);
  });

  it("rejects a short password", async () => {
    const response = await putPassword(climberId, { password: "short" });
    expect(response.statusCode).toBe(400);
    expect(errorCode(response)).toBe("VALIDATION_ERROR");
  });

  it("answers NOT_FOUND for someone on the team", async () => {
    const trainerUser = await app.db.user.findFirstOrThrow({ where: { role: "trainer" } });
    expect((await putPassword(trainerUser.id, { password: NEW_PASSWORD })).statusCode).toBe(404);
  });
});

describe("DELETE /climbers/:id", () => {
  it("archives the climber, who can no longer log in", async () => {
    const response = await app.inject({ method: "DELETE", url: `/climbers/${climberId}`, headers: admin });
    expect(response.statusCode).toBe(204);
    expect(await canLogIn("ana@example.com", TEST_PASSWORD)).toBe(false);
  });

  it("answers NOT_FOUND for an id that is not a number", async () => {
    expect((await app.inject({ method: "DELETE", url: "/climbers/abc", headers: admin })).statusCode).toBe(404);
  });
});

describe("/org/join-code", () => {
  it("shows the code and makes a new one that replaces it", async () => {
    const shown = await app.inject({ method: "GET", url: "/org/join-code", headers: admin });
    expect(shown.statusCode).toBe(200);
    const { joinCode } = joinCodeResponse.parse(shown.json());

    const reset = await app.inject({ method: "POST", url: "/org/join-code", headers: admin });
    expect(reset.statusCode).toBe(200);
    const next = joinCodeResponse.parse(reset.json()).joinCode;
    expect(next).not.toBe(joinCode);
    expect(next).toMatch(/^[A-Z2-9]{8}$/);
    expect(await app.db.auditEvent.count({ where: { action: "org_join_code_reset" } })).toBe(1);

    const old = await app.inject({
      method: "POST",
      url: "/auth/signup",
      payload: { joinCode, name: "Ivo", surname: "Kos", email: "ivo@example.com", password: NEW_PASSWORD },
    });
    expect(errorCode(old)).toBe("SIGNUP_REFUSED");
  });

  it("answers FORBIDDEN for a trainer", async () => {
    expect((await app.inject({ method: "GET", url: "/org/join-code", headers: trainer })).statusCode).toBe(403);
    expect((await app.inject({ method: "POST", url: "/org/join-code", headers: trainer })).statusCode).toBe(403);
  });
});
