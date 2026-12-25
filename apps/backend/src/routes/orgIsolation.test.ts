import {
  dashboardResponse,
  errorResponse,
  listAuditEventsResponse,
  listEnrollmentRequestsResponse,
  listGroupsResponse,
  listGuardiansResponse,
  listHoldColorsResponse,
  listMembersResponse,
  listRouteSettersResponse,
  listRoutesResponse,
  listSubscriptionsResponse,
  meResponse,
  memberResponse,
  overduePaymentsResponse,
  subscriptionSummaryResponse,
} from "@repo/shared";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { authHeaders, createLoginMember, createOrg, createUser, resetDb } from "../../test/db.js";
import { fakeJpeg } from "../../test/jpeg.js";
import { multipartFile } from "../../test/multipart.js";
import { config } from "../config.js";
import { buildServer } from "../server.js";
import { createMonthSessions, getGroupAttendance, setMonthSubscription } from "../services/attendance.js";
import { systemActor, type Actor } from "../services/audit.js";
import { isoDateIn, monthOf } from "../services/dates.js";
import { createEnrollmentRequest } from "../services/enrollmentRequests.js";
import { addGroupMember, createGroup } from "../services/groups.js";
import { createHoldColor } from "../services/holdColors.js";
import { createMember } from "../services/members.js";
import { createRouteLog } from "../services/routeLogs.js";
import { setRoutePhoto } from "../services/routePhotos.js";
import { createRoute, replaceRouteHolds } from "../services/routes.js";
import { createSubscription } from "../services/subscriptions.js";

// Two clubs in one database. Everything is asked as our admin; "their"
// records belong to the other club and must stay out of reach.
const today = isoDateIn(new Date(), config.GYM_TIME_ZONE);
const month = monthOf(today);
// The day before the first of this month.
const lastMonth = monthOf(new Date(Date.parse(`${month}-01T00:00:00.000Z`) - 86_400_000).toISOString().slice(0, 10));
const kids = { name: "Kids 2x", sessionsPerWeek: 2, price: 4500 };

type Club = {
  actor: Actor;
  trainerId: string;
  childId: string;
  guardianId: string;
  groupId: string;
  sessionId: string;
  subscriptionId: string;
  requestId: string;
  requestChildId: string;
  holdColorId: string;
  routeId: string;
  logId: string;
};

let app: FastifyInstance;
let admin: { authorization: string };
let ours: Club;
let theirs: Club;

const createClub = async (name: string, prefix: string): Promise<{ orgId: string; club: Club }> => {
  const orgId = await createOrg(app.db, name);
  const actor = systemActor(Number(orgId));
  const trainerId = String((await createLoginMember(app.db, orgId, "trainer", `${prefix}-trainer@example.com`)).userId);
  const child = await createMember(
    app.db,
    actor,
    { name: prefix, surname: "Child", birthday: "2015-03-01", guardians: [{ kind: "new", name: prefix, surname: "Parent" }] },
    today,
  );
  const group = await createGroup(app.db, actor, {
    ownerId: trainerId,
    days: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"],
    from: "17:00",
    to: "18:00",
    ageFrom: null,
    ageTo: null,
    maxMembers: null,
  });
  await addGroupMember(app.db, actor, group.id, child.id, today);
  await createMonthSessions(app.db, actor, group.id, month, today);
  const { sessions } = await getGroupAttendance(app.db, actor.orgId, group.id, month);
  const subscription = await createSubscription(app.db, actor, kids);
  await setMonthSubscription(app.db, actor, { groupId: group.id, month, memberId: child.id }, subscription.id);
  const request = await createEnrollmentRequest(app.db, actor, {
    parentName: prefix,
    parentEmail: `${prefix}-parent@example.com`,
    children: [{ name: "Tin", age: 8 }],
  });
  // Both clubs name their color the same: hold color names are unique per org.
  const holdColor = await createHoldColor(app.db, actor, { name: "Yellow", hex: "#ffd400" });
  const route = await createRoute(
    app.db,
    actor,
    { name: prefix, grade: "6b", holdColorId: holdColor.id, setterId: trainerId, setOn: today },
    today,
  );
  await setRoutePhoto(app.db, actor, config.UPLOAD_DIR, route.id, fakeJpeg(800, 600));
  await replaceRouteHolds(app.db, actor, route.id, [{ role: "start", cx: 0.5, cy: 0.9, rx: 0.03, ry: 0.02 }]);
  const log = await createRouteLog(
    app.db,
    { orgId: actor.orgId, userId: Number(trainerId) },
    route.id,
    { status: "sent", climbedOn: today },
    new Date(),
    config.GYM_TIME_ZONE,
  );
  return {
    orgId,
    club: {
      actor,
      trainerId,
      childId: child.id,
      guardianId: child.guardians[0]?.id ?? "",
      groupId: group.id,
      sessionId: sessions[0]?.id ?? "",
      subscriptionId: subscription.id,
      requestId: request.id,
      requestChildId: request.children[0]?.id ?? "",
      holdColorId: holdColor.id,
      routeId: route.id,
      logId: log.id,
    },
  };
};

beforeAll(async () => {
  app = await buildServer();
});

beforeEach(async () => {
  await resetDb(app.db);
  await rm(join(config.UPLOAD_DIR, "routes"), { recursive: true, force: true });
  const our = await createClub("Ours", "our");
  ours = our.club;
  theirs = (await createClub("Theirs", "their")).club;
  admin = await authHeaders(app.db, (await createLoginMember(app.db, our.orgId, "admin")).userId);
  await createLoginMember(app.db, String(theirs.actor.orgId), "admin", "their-admin@example.com");
});

afterAll(async () => {
  await app.close();
});

const call = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object) =>
  app.inject({ method, url, headers: admin, ...(payload ? { payload } : {}) });

const expectNotFound = async (response: Awaited<ReturnType<typeof call>>) => {
  expect(response.statusCode).toBe(404);
  expect(errorResponse.parse(response.json()).code).toBe("NOT_FOUND");
};

const groupBody = (ownerId: string) => ({ ownerId, days: ["monday"], from: "17:00", to: "18:00" });

const routeBody = (club: Club) => ({ grade: "7a", holdColorId: club.holdColorId, setterId: club.trainerId, setOn: today });

const uploadPhoto = (routeId: string) => {
  const { payload, headers } = multipartFile("photo", "photo.jpg", "image/jpeg", fakeJpeg(400, 300));
  return app.inject({ method: "PUT", url: `/routes/${routeId}/photo`, payload, headers: { ...admin, ...headers } });
};

describe("the logged-in member's org", () => {
  it("is part of /me", async () => {
    const me = meResponse.parse((await call("GET", "/me")).json());
    expect(me.org).toEqual({ id: String(ours.actor.orgId), name: "Ours" });
  });

  it("is the org of a member created through the API", async () => {
    const response = await call("POST", "/members", { name: "Nova", surname: "Novak" });
    expect(response.statusCode).toBe(201);
    expect(memberResponse.parse(response.json()).orgId).toBe(String(ours.actor.orgId));
  });
});

describe("lists hold only the org's own records", () => {
  it("members", async () => {
    const { items } = listMembersResponse.parse((await call("GET", "/members?pageSize=100")).json());
    expect(items.map((member) => member.id)).toContain(ours.childId);
    expect(items.every((member) => member.orgId === String(ours.actor.orgId))).toBe(true);
  });

  it("guardians", async () => {
    const { items } = listGuardiansResponse.parse((await call("GET", "/guardians")).json());
    expect(items.map((guardian) => guardian.id)).toEqual([ours.guardianId]);
  });

  it("groups", async () => {
    const { items } = listGroupsResponse.parse((await call("GET", "/groups")).json());
    expect(items.map((group) => group.id)).toEqual([ours.groupId]);
  });

  it("subscriptions, which may share a name with another org's", async () => {
    const { items } = listSubscriptionsResponse.parse((await call("GET", "/subscriptions")).json());
    expect(items.map((subscription) => subscription.id)).toEqual([ours.subscriptionId]);
  });

  it("the month's money", async () => {
    const summary = subscriptionSummaryResponse.parse((await call("GET", `/subscriptions/summary?month=${month}`)).json());
    expect(summary).toMatchObject({ members: 1, expected: kids.price });
  });

  it("overdue payments", async () => {
    for (const club of [ours, theirs]) {
      await app.db.memberMonth.create({
        data: {
          memberId: Number(club.childId),
          month: new Date(`${lastMonth}-01T00:00:00.000Z`),
          subscriptionId: Number(club.subscriptionId),
          subscriptionPrice: kids.price,
          subscriptionSessionsPerWeek: kids.sessionsPerWeek,
        },
      });
    }
    const { items } = overduePaymentsResponse.parse((await call("GET", "/subscriptions/overdue")).json());
    expect(items.map((item) => item.id)).toEqual([ours.childId]);
  });

  it("the dashboard", async () => {
    const dashboard = dashboardResponse.parse((await call("GET", "/dashboard")).json());
    expect(dashboard.activeMembers).toBe(1);
  });

  it("enrollment requests and the children waiting for a group", async () => {
    const list = listEnrollmentRequestsResponse.parse((await call("GET", "/enrollment-requests")).json());
    expect(list.items.map((request) => request.id)).toEqual([ours.requestId]);
    expect(Object.keys(list.waitingByGroup)).toEqual([ours.groupId]);
  });

  it("the activity log", async () => {
    const { items } = listAuditEventsResponse.parse((await call("GET", "/audit-events?limit=100")).json());
    expect(items.length).toBeGreaterThan(0);
    expect(await app.db.auditEvent.count({ where: { orgId: ours.actor.orgId } })).toBe(items.length);
    const log = listAuditEventsResponse.parse((await call("GET", `/audit-events?memberId=${theirs.childId}`)).json());
    expect(log.items).toEqual([]);
  });

  it("hold colors, which may share a name with another org's", async () => {
    const { items } = listHoldColorsResponse.parse((await call("GET", "/hold-colors")).json());
    expect(items.map((color) => color.id)).toEqual([ours.holdColorId]);
  });

  it("routes on the wall and stripped ones", async () => {
    const { items } = listRoutesResponse.parse((await call("GET", "/routes")).json());
    expect(items.map((route) => route.id)).toEqual([ours.routeId]);
    await app.db.route.updateMany({ data: { strippedAt: new Date() } });
    const stripped = listRoutesResponse.parse((await call("GET", "/routes?stripped=true")).json());
    expect(stripped.items.map((route) => route.id)).toEqual([ours.routeId]);
  });

  it("route setters", async () => {
    const { items } = listRouteSettersResponse.parse((await call("GET", "/routes/setters")).json());
    expect(items.map((setter) => setter.id)).toContain(ours.trainerId);
    expect(items.map((setter) => setter.id)).not.toContain(theirs.trainerId);
  });
});

describe("another org's records answer NOT_FOUND", () => {
  it("a member", async () => {
    const url = `/members/${theirs.childId}`;
    await expectNotFound(await call("GET", url));
    await expectNotFound(await call("PUT", url, { name: "Taken", surname: "Over" }));
    await expectNotFound(await call("PUT", `${url}/new`, { isNew: true }));
    await expectNotFound(await call("DELETE", url));
    expect(await app.db.member.findUnique({ where: { id: Number(theirs.childId) } })).toMatchObject({
      name: "their",
      deletedAt: null,
      isNew: false,
    });
  });

  it("a group and its members", async () => {
    const url = `/groups/${theirs.groupId}`;
    await expectNotFound(await call("GET", url));
    await expectNotFound(await call("PUT", url, groupBody(ours.trainerId)));
    await expectNotFound(await call("DELETE", url));
    await expectNotFound(await call("GET", `${url}/members`));
    await expectNotFound(await call("PUT", `${url}/members/${ours.childId}`));
    await expectNotFound(await call("DELETE", `${url}/members/${theirs.childId}`));
    expect(await app.db.groupMember.count({ where: { groupId: Number(theirs.groupId) } })).toBe(1);
  });

  it("a group's attendance, sessions and months", async () => {
    const url = `/groups/${theirs.groupId}`;
    const monthMember = `${url}/months/${month}/members/${theirs.childId}`;
    await expectNotFound(await call("GET", `${url}/attendance?month=${month}`));
    await expectNotFound(await call("POST", `${url}/sessions/month`, { month }));
    await expectNotFound(await call("POST", `${url}/sessions`, { date: today }));
    await expectNotFound(await call("DELETE", `${url}/sessions/${theirs.sessionId}`));
    await expectNotFound(await call("PUT", `${url}/sessions/${theirs.sessionId}/attendance/${theirs.childId}`));
    await expectNotFound(await call("DELETE", `${url}/sessions/${theirs.sessionId}/attendance/${theirs.childId}`));
    await expectNotFound(await call("PUT", monthMember, { joinGroup: false }));
    await expectNotFound(await call("DELETE", monthMember));
    await expectNotFound(await call("PUT", `${monthMember}/subscription`, { subscriptionId: null }));
    await expectNotFound(await call("PUT", `${monthMember}/paid`, { paid: true }));
    await expectNotFound(await call("PUT", `${monthMember}/comment`, { comment: "seen" }));
    expect(await app.db.memberMonth.findFirst({ where: { memberId: Number(theirs.childId) } })).toMatchObject({
      subscriptionId: Number(theirs.subscriptionId),
      paid: false,
      comment: null,
    });
  });

  it("a subscription", async () => {
    await expectNotFound(await call("PUT", `/subscriptions/${theirs.subscriptionId}`, { ...kids, price: 1 }));
    expect((await app.db.subscription.findUnique({ where: { id: Number(theirs.subscriptionId) } }))?.price).toBe(kids.price);
  });

  it("an enrollment request", async () => {
    const child = `/enrollment-requests/${theirs.requestId}/children/${theirs.requestChildId}`;
    await expectNotFound(await call("PUT", `${child}/group`, { groupId: null }));
    await expectNotFound(await call("POST", `${child}/accept`, { surname: "Novak", groupId: ours.groupId }));
    await expectNotFound(await call("POST", `${child}/reject`));
    await expectNotFound(await call("POST", `${child}/reopen`));
    await expectNotFound(await call("DELETE", `/enrollment-requests/${theirs.requestId}`));
    expect(await app.db.enrollmentChild.findUnique({ where: { id: Number(theirs.requestChildId) } })).toMatchObject({
      status: "pending",
      groupId: Number(theirs.groupId),
    });
  });

  it("a hold color", async () => {
    await expectNotFound(await call("PUT", `/hold-colors/${theirs.holdColorId}`, { name: "Taken", hex: "#000000" }));
    expect(await app.db.holdColor.findUnique({ where: { id: Number(theirs.holdColorId) } })).toMatchObject({
      name: "Yellow",
      hex: "#ffd400",
    });
  });

  it("a route, its photo and its holds", async () => {
    const url = `/routes/${theirs.routeId}`;
    const before = await app.db.route.findUnique({ where: { id: Number(theirs.routeId) } });
    await expectNotFound(await call("GET", url));
    await expectNotFound(await call("PUT", url, routeBody(ours)));
    await expectNotFound(await call("POST", `${url}/strip`));
    await expectNotFound(await call("GET", `${url}/photo`));
    await expectNotFound(await uploadPhoto(theirs.routeId));
    await expectNotFound(await call("PUT", `${url}/holds`, { holds: [] }));
    expect(await app.db.route.findUnique({ where: { id: Number(theirs.routeId) } })).toEqual(before);
    expect(await app.db.routeHold.count({ where: { routeId: Number(theirs.routeId) } })).toBe(1);
  });

  it("a stripped route", async () => {
    const stripped = await app.db.route.update({ where: { id: Number(theirs.routeId) }, data: { strippedAt: new Date() } });
    await expectNotFound(await call("POST", `/routes/${theirs.routeId}/unstrip`));
    expect((await app.db.route.findUnique({ where: { id: stripped.id } }))?.strippedAt).toEqual(stripped.strippedAt);
  });

  it("a route's logs", async () => {
    const url = `/routes/${theirs.routeId}/logs`;
    await expectNotFound(await call("GET", url));
    await expectNotFound(await call("POST", url, { status: "flash", climbedOn: today }));
    await expectNotFound(await call("DELETE", `${url}/${theirs.logId}`));
    expect(await app.db.routeLog.count({ where: { routeId: Number(theirs.routeId) } })).toBe(1);
  });

  it("a route's comments", async () => {
    const comment = await app.db.routeComment.create({
      data: { routeId: Number(theirs.routeId), userId: Number(theirs.trainerId), text: "Theirs" },
    });
    const url = `/routes/${theirs.routeId}/comments`;
    await expectNotFound(await call("GET", url));
    await expectNotFound(await call("POST", url, { text: "Ours" }));
    await expectNotFound(await call("DELETE", `${url}/${comment.id}`));
    // Their comment through our route's address.
    await expectNotFound(await call("DELETE", `/routes/${ours.routeId}/comments/${comment.id}`));
    expect(await app.db.routeComment.findMany({ select: { text: true } })).toEqual([{ text: "Theirs" }]);
  });
});

describe("our records cannot be tied to another org's", () => {
  it("a new member to their guardian", async () => {
    const body = { name: "Nova", surname: "Novak", guardians: [{ kind: "existing", guardianId: theirs.guardianId }] };
    await expectNotFound(await call("POST", "/members", body));
    await expectNotFound(await call("PUT", `/members/${ours.childId}`, body));
  });

  it("a group to their trainer", async () => {
    await expectNotFound(await call("POST", "/groups", groupBody(theirs.trainerId)));
    await expectNotFound(await call("PUT", `/groups/${ours.groupId}`, groupBody(theirs.trainerId)));
  });

  it("our group to their member", async () => {
    await expectNotFound(await call("PUT", `/groups/${ours.groupId}/members/${theirs.childId}`));
    await expectNotFound(
      await call("PUT", `/groups/${ours.groupId}/months/${month}/members/${theirs.childId}`, { joinGroup: true }),
    );
  });

  it("our member's month to their subscription", async () => {
    const url = `/groups/${ours.groupId}/months/${month}/members/${ours.childId}/subscription`;
    await expectNotFound(await call("PUT", url, { subscriptionId: theirs.subscriptionId }));
  });

  it("our enrollment request to their group", async () => {
    const child = `/enrollment-requests/${ours.requestId}/children/${ours.requestChildId}`;
    await expectNotFound(await call("PUT", `${child}/group`, { groupId: theirs.groupId }));
    await expectNotFound(await call("POST", `${child}/accept`, { surname: "Novak", groupId: theirs.groupId }));
  });

  it("a route to their hold color", async () => {
    const body = { ...routeBody(ours), holdColorId: theirs.holdColorId };
    await expectNotFound(await call("POST", "/routes", body));
    await expectNotFound(await call("PUT", `/routes/${ours.routeId}`, body));
  });

  it("a route to their setter", async () => {
    const body = { ...routeBody(ours), setterId: theirs.trainerId };
    await expectNotFound(await call("POST", "/routes", body));
    await expectNotFound(await call("PUT", `/routes/${ours.routeId}`, body));
    expect(await app.db.route.count({ where: { orgId: ours.actor.orgId } })).toBe(1);
  });
});

describe("another org's accounts answer NOT_FOUND", () => {
  const PASSWORD = "a takeover password";
  const accountOf = (id: string | number) =>
    app.db.user.findUniqueOrThrow({
      where: { id: Number(id) },
      select: { role: true, memberId: true, deletedAt: true, login: { select: { passwordHash: true } } },
    });

  it("their team member: role, password and removal", async () => {
    const before = await accountOf(theirs.trainerId);
    const url = `/team/${theirs.trainerId}`;
    await expectNotFound(await app.inject({ method: "PATCH", url, payload: { role: "admin" }, headers: admin }));
    await expectNotFound(await call("PUT", `${url}/password`, { password: PASSWORD }));
    await expectNotFound(await call("DELETE", url));
    expect(await accountOf(theirs.trainerId)).toEqual(before);
  });

  it("their climber: member link, password and removal", async () => {
    const { userId } = await createUser(app.db, String(theirs.actor.orgId), "climber");
    const before = await accountOf(userId);
    const url = `/climbers/${userId}`;
    await expectNotFound(await call("PUT", `${url}/member`, { memberId: ours.childId }));
    await expectNotFound(await call("PUT", `${url}/member`, { memberId: null }));
    await expectNotFound(await call("PUT", `${url}/password`, { password: PASSWORD }));
    await expectNotFound(await call("DELETE", url));
    expect(await accountOf(userId)).toEqual(before);
  });

  it("their member or climber added to our team", async () => {
    const { userId } = await createUser(app.db, String(theirs.actor.orgId), "climber");
    await expectNotFound(await call("POST", "/team", { kind: "existing", memberId: theirs.childId, role: "admin", password: PASSWORD }));
    await expectNotFound(await call("POST", "/team", { kind: "climber", userId: String(userId), role: "admin" }));
    expect(await accountOf(userId)).toMatchObject({ role: "climber" });
    expect(await app.db.user.count({ where: { memberId: Number(theirs.childId) } })).toBe(0);
  });

  it("our climber linked to their member", async () => {
    const { userId } = await createUser(app.db, String(ours.actor.orgId), "climber");
    await expectNotFound(await call("PUT", `/climbers/${userId}/member`, { memberId: theirs.childId }));
    expect(await accountOf(userId)).toMatchObject({ memberId: null });
  });

  it("their signup link stays theirs when we read or renew ours", async () => {
    const codeOf = async (orgId: number) =>
      (await app.db.org.findUniqueOrThrow({ where: { id: orgId }, select: { joinCode: true } })).joinCode;
    const theirCode = await codeOf(theirs.actor.orgId);
    expect((await call("GET", "/org/join-code")).json()).toEqual({ joinCode: await codeOf(ours.actor.orgId) });
    expect((await call("POST", "/org/join-code")).statusCode).toBe(200);
    expect(await codeOf(theirs.actor.orgId)).toBe(theirCode);
  });
});

describe("values unique within an org", () => {
  it("lets two orgs use the same tax number", async () => {
    const taxNumber = "12345678901";
    await app.db.member.update({ where: { id: Number(theirs.childId) }, data: { taxNumber } });
    const response = await call("POST", "/members", { name: "Nova", surname: "Novak", taxNumber });
    expect(response.statusCode).toBe(201);
    expect((await call("POST", "/members", { name: "Druga", surname: "Novak", taxNumber })).statusCode).toBe(409);
  });
});
