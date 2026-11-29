import { errorResponse, listTeamResponse, teamMemberResponse } from "@repo/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { authHeaders, createLoginMember, createOrg, resetDb, TEST_PASSWORD } from "../../test/db.js";
import { buildServer } from "../server.js";
import { systemActor } from "../services/audit.js";
import { login } from "../services/auth.js";
import { addGroupMember, createGroup, listGroupMembers } from "../services/groups.js";

const NEW_PASSWORD = "a brand new password";
const TODAY = "2026-11-16";

let app: FastifyInstance;
let orgId: string;
let adminId: number;
let trainerId: number;
let admin: { authorization: string };
let trainer: { authorization: string };

beforeAll(async () => {
  app = await buildServer();
});

beforeEach(async () => {
  await resetDb(app.db);
  orgId = await createOrg(app.db);
  adminId = (await createLoginMember(app.db, orgId, "admin")).memberId;
  trainerId = (await createLoginMember(app.db, orgId, "trainer")).memberId;
  admin = await authHeaders(app.db, adminId);
  trainer = await authHeaders(app.db, trainerId);
});

afterAll(async () => {
  await app.close();
});

type Headers = Record<string, string>;

const post = (payload: object, headers: Headers = admin) =>
  app.inject({ method: "POST", url: "/team", payload, headers });

const patch = (id: number | string, payload: object, headers: Headers = admin) =>
  app.inject({ method: "PATCH", url: `/team/${id}`, payload, headers });

const putPassword = (id: number | string, payload: object, headers: Headers = admin) =>
  app.inject({ method: "PUT", url: `/team/${id}/password`, payload, headers });

const remove = (id: number | string, headers: Headers = admin) =>
  app.inject({ method: "DELETE", url: `/team/${id}`, headers });

const createTrainerGroup = () =>
  createGroup(app.db, systemActor(Number(orgId)), {
    ownerId: String(trainerId),
    days: ["monday"],
    from: "18:00",
    to: "19:00",
    ageFrom: null,
    ageTo: null,
    maxMembers: null,
  });

const errorCode = (response: { json: () => unknown }) => errorResponse.parse(response.json()).code;

const createMember = (email: string | null = "iva@example.com") =>
  app.db.member.create({
    data: { orgId: Number(orgId), name: "Iva", surname: "Horvat", birthday: new Date("1985-04-02"), email, role: "member" },
    select: { id: true },
  });

const canLogIn = async (email: string, password: string): Promise<boolean> =>
  login(app.db, { email, password }, new Date()).then(
    () => true,
    () => false,
  );

const newPerson = { kind: "new", name: "Ana", surname: "Kos", email: "Ana@Example.com", role: "trainer", password: NEW_PASSWORD };

describe("GET /team", () => {
  it("lists the members who can log in, and nobody else", async () => {
    await createMember();
    const response = await app.inject({ method: "GET", url: "/team", headers: admin });
    expect(response.statusCode).toBe(200);
    expect(listTeamResponse.parse(response.json()).items.map((member) => [member.id, member.role])).toEqual([
      [String(adminId), "admin"],
      [String(trainerId), "trainer"],
    ]);
  });

  it("leaves out another club's team", async () => {
    const otherOrg = await createOrg(app.db, "Other club");
    await createLoginMember(app.db, otherOrg, "trainer", "other@example.com");
    const response = await app.inject({ method: "GET", url: "/team", headers: admin });
    expect(listTeamResponse.parse(response.json()).items).toHaveLength(2);
  });

  it("answers FORBIDDEN for a trainer", async () => {
    const response = await app.inject({ method: "GET", url: "/team", headers: trainer });
    expect(response.statusCode).toBe(403);
    expect(errorCode(response)).toBe("FORBIDDEN");
  });

  it("answers UNAUTHORIZED without a session", async () => {
    const response = await app.inject({ method: "GET", url: "/team" });
    expect(response.statusCode).toBe(401);
  });
});

describe("POST /team", () => {
  it("creates a new person who can log in", async () => {
    const response = await post(newPerson);
    expect(response.statusCode).toBe(201);
    expect(teamMemberResponse.parse(response.json())).toMatchObject({
      name: "Ana",
      surname: "Kos",
      email: "ana@example.com",
      role: "trainer",
    });
    expect(await canLogIn("ana@example.com", NEW_PASSWORD)).toBe(true);
    expect(await app.db.auditEvent.count({ where: { action: "login_created", actorId: adminId } })).toBe(1);
  });

  it("makes an existing member a trainer and takes them out of their groups", async () => {
    const { id } = await createMember();
    const group = await createTrainerGroup();
    await addGroupMember(app.db, systemActor(Number(orgId)), group.id, String(id), TODAY);

    const response = await post({ kind: "existing", memberId: String(id), role: "trainer", password: NEW_PASSWORD });
    expect(response.statusCode).toBe(201);
    expect(teamMemberResponse.parse(response.json())).toMatchObject({ id: String(id), role: "trainer" });
    expect(await canLogIn("iva@example.com", NEW_PASSWORD)).toBe(true);
    expect((await listGroupMembers(app.db, Number(orgId), group.id)).items).toEqual([]);
  });

  it.each([
    ["a short password", { password: "short" }],
    ["a role that cannot log in", { role: "member" }],
    ["an invalid email", { email: "ana@" }],
    ["no name", { name: "" }],
  ])("rejects %s", async (_label, override) => {
    const response = await post({ ...newPerson, ...override });
    expect(response.statusCode).toBe(400);
    expect(errorCode(response)).toBe("VALIDATION_ERROR");
  });

  it("rejects an existing member without an email", async () => {
    const { id } = await createMember(null);
    const response = await post({ kind: "existing", memberId: String(id), role: "trainer", password: NEW_PASSWORD });
    expect(response.statusCode).toBe(400);
    expect(errorCode(response)).toBe("VALIDATION_ERROR");
  });

  it("answers CONFLICT for an email another team member logs in with", async () => {
    const response = await post({ ...newPerson, email: "trainer@example.com" });
    expect(response.statusCode).toBe(409);
    expect(errorCode(response)).toBe("CONFLICT");
  });

  it("answers CONFLICT for someone already on the team, keeping their password", async () => {
    const response = await post({ kind: "existing", memberId: String(trainerId), role: "admin", password: NEW_PASSWORD });
    expect(response.statusCode).toBe(409);
    expect(await canLogIn("trainer@example.com", TEST_PASSWORD)).toBe(true);
  });

  it("answers NOT_FOUND for a member of another club", async () => {
    const otherOrg = await createOrg(app.db, "Other club");
    const other = await app.db.member.create({
      data: { orgId: Number(otherOrg), name: "Eva", surname: "Other", email: "eva@example.com", role: "member" },
      select: { id: true },
    });
    const response = await post({ kind: "existing", memberId: String(other.id), role: "trainer", password: NEW_PASSWORD });
    expect(response.statusCode).toBe(404);
  });

  it("answers FORBIDDEN for a trainer, before validating the body", async () => {
    const response = await post({}, trainer);
    expect(response.statusCode).toBe(403);
  });
});

describe("PATCH /team/:id", () => {
  it("makes a trainer an admin", async () => {
    const response = await patch(trainerId, { role: "admin" });
    expect(response.statusCode).toBe(200);
    expect(teamMemberResponse.parse(response.json())).toMatchObject({ id: String(trainerId), role: "admin" });
  });

  it("refuses to change the admin's own role", async () => {
    const response = await patch(adminId, { role: "trainer" });
    expect(response.statusCode).toBe(403);
    expect(errorCode(response)).toBe("FORBIDDEN");
  });

  it("answers CONFLICT for a trainer who owns groups", async () => {
    await createTrainerGroup();
    const response = await patch(trainerId, { role: "admin" });
    expect(response.statusCode).toBe(409);
    expect(errorCode(response)).toBe("CONFLICT");
  });

  it("rejects a role that cannot log in", async () => {
    const response = await patch(trainerId, { role: "member" });
    expect(response.statusCode).toBe(400);
    expect(errorCode(response)).toBe("VALIDATION_ERROR");
  });

  it("answers NOT_FOUND for a member who is not on the team", async () => {
    const { id } = await createMember();
    expect((await patch(id, { role: "trainer" })).statusCode).toBe(404);
  });

  it("answers FORBIDDEN for a trainer", async () => {
    expect((await patch(trainerId, { role: "admin" }, trainer)).statusCode).toBe(403);
  });
});

describe("PUT /team/:id/password", () => {
  it("sets a new password and ends the team member's sessions", async () => {
    const response = await putPassword(trainerId, { password: NEW_PASSWORD });
    expect(response.statusCode).toBe(204);
    expect(await canLogIn("trainer@example.com", NEW_PASSWORD)).toBe(true);
    expect(await canLogIn("trainer@example.com", TEST_PASSWORD)).toBe(false);
    expect((await app.inject({ method: "GET", url: "/me", headers: trainer })).statusCode).toBe(401);
  });

  it("lets an admin set their own password", async () => {
    expect((await putPassword(adminId, { password: NEW_PASSWORD })).statusCode).toBe(204);
    expect(await canLogIn("admin@example.com", NEW_PASSWORD)).toBe(true);
  });

  it("rejects a short password", async () => {
    const response = await putPassword(trainerId, { password: "short" });
    expect(response.statusCode).toBe(400);
    expect(errorCode(response)).toBe("VALIDATION_ERROR");
  });

  it("answers NOT_FOUND for a member who is not on the team", async () => {
    const { id } = await createMember();
    expect((await putPassword(id, { password: NEW_PASSWORD })).statusCode).toBe(404);
  });

  it("answers FORBIDDEN for a trainer", async () => {
    expect((await putPassword(trainerId, { password: NEW_PASSWORD }, trainer)).statusCode).toBe(403);
  });
});

describe("DELETE /team/:id", () => {
  it("turns the trainer into a member who can no longer log in", async () => {
    const response = await remove(trainerId);
    expect(response.statusCode).toBe(204);
    expect(await app.db.member.findUnique({ where: { id: trainerId }, select: { role: true, deletedAt: true } })).toEqual({
      role: "member",
      deletedAt: null,
    });
    expect(await app.db.login.count({ where: { memberId: trainerId } })).toBe(0);
    expect(await canLogIn("trainer@example.com", TEST_PASSWORD)).toBe(false);
    expect((await app.inject({ method: "GET", url: "/me", headers: trainer })).statusCode).toBe(401);
  });

  it("refuses to remove the admin's own access", async () => {
    const response = await remove(adminId);
    expect(response.statusCode).toBe(403);
    expect(await canLogIn("admin@example.com", TEST_PASSWORD)).toBe(true);
  });

  it("answers CONFLICT for a trainer who owns groups, keeping their access", async () => {
    await createTrainerGroup();
    const response = await remove(trainerId);
    expect(response.statusCode).toBe(409);
    expect(await canLogIn("trainer@example.com", TEST_PASSWORD)).toBe(true);
  });

  it("answers NOT_FOUND for a member who is not on the team", async () => {
    const { id } = await createMember();
    expect((await remove(id)).statusCode).toBe(404);
  });

  it("answers FORBIDDEN for a trainer", async () => {
    expect((await remove(adminId, trainer)).statusCode).toBe(403);
  });
});
