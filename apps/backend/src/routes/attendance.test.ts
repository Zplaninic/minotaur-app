import {
  errorResponse,
  groupAttendanceResponse,
  listGroupMembersResponse,
  MAX_MONTH_COMMENT_LENGTH,
  trainingSessionResponse,
} from "@repo/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  authHeaders,
  type AuthHeaders,
  createClubMember,
  createLoginMember,
  createOrg,
  resetDb,
} from "../../test/db.js";
import { config } from "../config.js";
import { buildServer } from "../server.js";
import { systemActor } from "../services/audit.js";
import { isoDateIn, monthOf, trainingDates } from "../services/dates.js";
import { addGroupMember, createGroup } from "../services/groups.js";
import { createSubscription } from "../services/subscriptions.js";


// Routes use the real clock, so the dates follow the gym's current month.
const today = isoDateIn(new Date(), config.GYM_TIME_ZONE);
const thisMonth = monthOf(today);
const [year = 0, monthNumber = 1] = thisMonth.split("-").map(Number);
const lastMonth = monthNumber === 1 ? `${year - 1}-12` : `${year}-${String(monthNumber - 1).padStart(2, "0")}`;
const nextMonth = monthNumber === 12 ? `${year + 1}-01` : `${year}-${String(monthNumber + 1).padStart(2, "0")}`;
// Always today or earlier.
const firstOfThisMonth = `${thisMonth}-01`;

let app: FastifyInstance;
let trainer: AuthHeaders;
let groupId: string;
let childId: string;
let orgId: string;

beforeAll(async () => {
  app = await buildServer();
});

beforeEach(async () => {
  await resetDb(app.db);
  orgId = await createOrg(app.db);
  const trainerMember = await createLoginMember(app.db, orgId, "trainer");
  trainer = await authHeaders(app.db, trainerMember.userId);
  groupId = (
    await createGroup(app.db, systemActor(Number(orgId)), {
      ownerId: String(trainerMember.userId),
      days: ["monday", "wednesday"],
      from: "18:00",
      to: "19:00",
      ageFrom: null,
      ageTo: null,
      maxMembers: null,
    })
  ).id;
  childId = String((await createClubMember(app.db, orgId)).memberId);
  await addGroupMember(app.db, systemActor(Number(orgId)), groupId, childId, today);
});

afterAll(async () => {
  await app.close();
});

const getMonth = (month: string, headers: Record<string, string> = trainer) =>
  app.inject({ method: "GET", url: `/groups/${groupId}/attendance?month=${month}`, headers });

const addSession = (date: string) =>
  app.inject({ method: "POST", url: `/groups/${groupId}/sessions`, payload: { date }, headers: trainer });

describe("GET /groups/:id/attendance", () => {
  it("returns the month's sessions and members", async () => {
    await app.inject({
      method: "POST",
      url: `/groups/${groupId}/sessions/month`,
      payload: { month: thisMonth },
      headers: trainer,
    });
    const response = await getMonth(thisMonth);
    expect(response.statusCode).toBe(200);
    const body = groupAttendanceResponse.parse(response.json());
    expect(body.sessions).toHaveLength(trainingDates(thisMonth, ["monday", "wednesday"]).length);
    expect(body.members.map((member) => member.id)).toEqual([childId]);
  });

  it.each(["2026-13", "2026-11"])("rejects the month %s", async (month) => {
    const response = await getMonth(month);
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("answers UNAUTHORIZED when logged out", async () => {
    const response = await getMonth("2026-11", {});
    expect(response.statusCode).toBe(401);
  });
});

describe("POST /groups/:id/sessions/month", () => {
  it("rejects a missing month", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/groups/${groupId}/sessions/month`,
      payload: {},
      headers: trainer,
    });
    expect(response.statusCode).toBe(400);
  });
});

describe("POST /groups/:id/sessions", () => {
  it("adds a session and answers CONFLICT for the same date again", async () => {
    const created = await addSession(`${thisMonth}-07`);
    expect(created.statusCode).toBe(201);
    expect(trainingSessionResponse.parse(created.json()).date).toBe(`${thisMonth}-07`);

    const again = await addSession(`${thisMonth}-07`);
    expect(again.statusCode).toBe(409);
    expect(errorResponse.parse(again.json()).code).toBe("CONFLICT");
  });

  it("rejects a date outside the current and next month", async () => {
    const response = await addSession(`${lastMonth}-15`);
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("rejects a date that is not an ISO date", async () => {
    const response = await addSession("7.11.2026");
    expect(response.statusCode).toBe(400);
  });
});

describe("DELETE /groups/:id/sessions/:sessionId", () => {
  it("deletes a session nobody attended", async () => {
    const sessionId = trainingSessionResponse.parse((await addSession(`${thisMonth}-07`)).json()).id;
    const response = await app.inject({
      method: "DELETE",
      url: `/groups/${groupId}/sessions/${sessionId}`,
      headers: trainer,
    });
    expect(response.statusCode).toBe(204);
  });
});

describe("PUT and DELETE /groups/:id/sessions/:sessionId/attendance/:memberId", () => {
  it("ticks and unticks a member", async () => {
    const sessionId = trainingSessionResponse.parse((await addSession(firstOfThisMonth)).json()).id;
    const url = `/groups/${groupId}/sessions/${sessionId}/attendance/${childId}`;

    expect((await app.inject({ method: "PUT", url, headers: trainer })).statusCode).toBe(204);
    expect(groupAttendanceResponse.parse((await getMonth(thisMonth)).json()).members[0]?.attendedSessionIds).toEqual([
      sessionId,
    ]);

    expect((await app.inject({ method: "DELETE", url, headers: trainer })).statusCode).toBe(204);
    expect(groupAttendanceResponse.parse((await getMonth(thisMonth)).json()).members[0]?.attendedSessionIds).toEqual(
      [],
    );
  });

  it("rejects a session far in the future", async () => {
    const sessionId = trainingSessionResponse.parse((await addSession(`${nextMonth}-15`)).json()).id;
    const response = await app.inject({
      method: "PUT",
      url: `/groups/${groupId}/sessions/${sessionId}/attendance/${childId}`,
      headers: trainer,
    });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });
});

describe("PUT and DELETE /groups/:id/months/:month/members/:memberId", () => {
  it("removes a member from a month and adds them back", async () => {
    await addSession(firstOfThisMonth);
    const url = `/groups/${groupId}/months/${thisMonth}/members/${childId}`;

    expect((await app.inject({ method: "DELETE", url, headers: trainer })).statusCode).toBe(204);
    expect(groupAttendanceResponse.parse((await getMonth(thisMonth)).json()).members).toEqual([]);

    const response = await app.inject({ method: "PUT", url, payload: { joinGroup: false }, headers: trainer });
    expect(response.statusCode).toBe(204);
    expect(groupAttendanceResponse.parse((await getMonth(thisMonth)).json()).members).toHaveLength(1);
  });

  it("adds a member who is not in the group, and to the group when asked", async () => {
    await addSession(firstOfThisMonth);
    const visitorId = String((await createClubMember(app.db, orgId, "visitor@example.com")).memberId);
    const url = `/groups/${groupId}/months/${thisMonth}/members/${visitorId}`;

    const response = await app.inject({ method: "PUT", url, payload: { joinGroup: true }, headers: trainer });
    expect(response.statusCode).toBe(204);
    expect(groupAttendanceResponse.parse((await getMonth(thisMonth)).json()).members).toHaveLength(2);
    const groupMembers = await app.inject({ method: "GET", url: `/groups/${groupId}/members`, headers: trainer });
    expect(listGroupMembersResponse.parse(groupMembers.json()).items.map((member) => member.id)).toContain(visitorId);
  });

  it("rejects a missing body", async () => {
    await addSession(firstOfThisMonth);
    const response = await app.inject({
      method: "PUT",
      url: `/groups/${groupId}/months/${thisMonth}/members/${childId}`,
      headers: trainer,
    });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("rejects a month that is not YYYY-MM", async () => {
    const response = await app.inject({
      method: "PUT",
      url: `/groups/${groupId}/months/${firstOfThisMonth}/members/${childId}`,
      payload: { joinGroup: false },
      headers: trainer,
    });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });
});

describe("PUT /groups/:id/months/:month/members/:memberId/subscription", () => {
  const url = () => `/groups/${groupId}/months/${thisMonth}/members/${childId}/subscription`;
  const put = (payload: object, headers: Record<string, string> = trainer) =>
    app.inject({ method: "PUT", url: url(), payload, headers });

  it("lets a trainer set and clear a member's subscription", async () => {
    await addSession(firstOfThisMonth);
    const subscription = await createSubscription(
      app.db,
      systemActor(Number(orgId)),
      { billing: "monthly", name: "Kids 2x", sessionsPerWeek: 2, price: 4500 },
    );

    expect((await put({ subscriptionId: subscription.id })).statusCode).toBe(204);
    expect(groupAttendanceResponse.parse((await getMonth(thisMonth)).json()).members[0]?.subscription).toEqual({
      id: subscription.id,
      name: "Kids 2x",
      billing: "monthly",
      sessionsPerWeek: 2,
      price: 4500,
      days: null,
      discountPercent: null,
      amount: 4500,
    });

    expect((await put({ subscriptionId: null })).statusCode).toBe(204);
    expect(groupAttendanceResponse.parse((await getMonth(thisMonth)).json()).members[0]?.subscription).toBeNull();
  });

  it.each([
    ["no body field", {}],
    ["an empty id", { subscriptionId: "" }],
  ])("rejects %s", async (_label, payload) => {
    await addSession(firstOfThisMonth);
    const response = await put(payload);
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("answers NOT_FOUND for an unknown subscription", async () => {
    await addSession(firstOfThisMonth);
    const response = await put({ subscriptionId: "999999" });
    expect(response.statusCode).toBe(404);
  });

  it("answers UNAUTHORIZED without a session", async () => {
    const response = await put({ subscriptionId: null }, {});
    expect(response.statusCode).toBe(401);
  });
});

describe("PUT /groups/:id/months/:month/members/:memberId/paid", () => {
  const put = (payload: object, headers: Record<string, string> = trainer) =>
    app.inject({
      method: "PUT",
      url: `/groups/${groupId}/months/${thisMonth}/members/${childId}/paid`,
      payload,
      headers,
    });

  it("marks a member's month paid", async () => {
    await addSession(firstOfThisMonth);
    const subscription = await createSubscription(
      app.db,
      systemActor(Number(orgId)),
      { billing: "monthly", name: "Kids 2x", sessionsPerWeek: 2, price: 4500 },
    );
    await app.inject({
      method: "PUT",
      url: `/groups/${groupId}/months/${thisMonth}/members/${childId}/subscription`,
      payload: { subscriptionId: subscription.id },
      headers: trainer,
    });
    expect((await put({ paid: true })).statusCode).toBe(204);
    expect(groupAttendanceResponse.parse((await getMonth(thisMonth)).json()).members[0]?.paid).toBe(true);
  });

  it("rejects a body without a boolean", async () => {
    await addSession(firstOfThisMonth);
    const response = await put({ paid: "yes" });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("rejects a member who is not on the month's roster", async () => {
    const response = await put({ paid: true });
    expect(response.statusCode).toBe(400);
  });

  it("rejects paid without a subscription", async () => {
    await addSession(firstOfThisMonth);
    const response = await put({ paid: true });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("answers UNAUTHORIZED without a session", async () => {
    expect((await put({ paid: true }, {})).statusCode).toBe(401);
  });
});

describe("PUT /groups/:id/months/:month/members/:memberId/comment", () => {
  const put = (payload: object, headers: Record<string, string> = trainer) =>
    app.inject({
      method: "PUT",
      url: `/groups/${groupId}/months/${thisMonth}/members/${childId}/comment`,
      payload,
      headers,
    });
  const savedComment = async () =>
    groupAttendanceResponse.parse((await getMonth(thisMonth)).json()).members[0]?.comment;

  it("sets a trimmed comment and clears it with blank text", async () => {
    await addSession(firstOfThisMonth);
    expect((await put({ comment: " Injured knee " })).statusCode).toBe(204);
    expect(await savedComment()).toBe("Injured knee");

    expect((await put({ comment: "  " })).statusCode).toBe(204);
    expect(await savedComment()).toBeNull();
  });

  it("rejects a comment over the limit", async () => {
    await addSession(firstOfThisMonth);
    const response = await put({ comment: "a".repeat(MAX_MONTH_COMMENT_LENGTH + 1) });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("rejects a member who is not on the month's roster", async () => {
    const response = await put({ comment: "Injured knee" });
    expect(response.statusCode).toBe(400);
  });

  it("answers UNAUTHORIZED without a session", async () => {
    expect((await put({ comment: "Injured knee" }, {})).statusCode).toBe(401);
  });
});
