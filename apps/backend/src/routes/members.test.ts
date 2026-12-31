import {
  errorResponse,
  importMembersResponse,
  listArchivedMembersResponse,
  listMembersResponse,
  memberDiscountResponse,
  memberHistoryResponse,
  memberResponse,
} from "@repo/shared";
import type { FastifyInstance } from "fastify";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  authHeaders,
  type AuthHeaders,
  createClubMember,
  createLoginMember,
  createOrg,
  LOGGED_OUT,
  loggedInAs,
  resetDb,
} from "../../test/db.js";
import { buildServer } from "../server.js";
import { addTrainingSession, createMonthSessions, markAttendance } from "../services/attendance.js";
import { setMonthComment, setMonthSubscription } from "../services/memberMonths.js";
import { setMonthPaid } from "../services/payments.js";
import { systemActor } from "../services/audit.js";
import { createDiscount } from "../services/discounts.js";
import { addGroupMember, archiveGroup, createGroup } from "../services/groups.js";
import { createSubscription } from "../services/subscriptions.js";

let app: FastifyInstance;
let orgId: string;
let headers: AuthHeaders;

beforeAll(async () => {
  app = await buildServer();
});

beforeEach(async () => {
  await resetDb(app.db);
  orgId = await createOrg(app.db);
  headers = await loggedInAs(app.db, orgId, "admin");
});

afterAll(async () => {
  await app.close();
});

const body = () => ({ name: "Marko", surname: "Babić", birthday: "1990-05-01" });

const post = (payload: object, as = headers) => app.inject({ method: "POST", url: "/members", payload, headers: as });

// Puts members on the roster of a new group for the month; their month rows must exist.
const putOnRoster = async (month: Date, memberIds: readonly string[]) => {
  const { userId } = await createLoginMember(app.db, orgId, "trainer", "roster-trainer@example.com");
  const group = await createGroup(app.db, systemActor(Number(orgId)), {
    ownerId: String(userId),
    days: ["monday"],
    from: "17:00",
    to: "18:00",
    ageFrom: null,
    ageTo: null,
    maxMembers: null,
  });
  await app.db.groupMonthMember.createMany({
    data: memberIds.map((memberId) => ({ groupId: Number(group.id), month, memberId: Number(memberId) })),
  });
};

describe("POST /members", () => {
  it("creates a member", async () => {
    const response = await post(body());
    expect(response.statusCode).toBe(201);
    expect(memberResponse.parse(response.json())).toMatchObject({ name: "Marko", guardians: [], user: null });
  });

  it("creates a member without a birthday", async () => {
    const { birthday: _birthday, ...withoutBirthday } = body();
    const response = await post(withoutBirthday);
    expect(response.statusCode).toBe(201);
    expect(memberResponse.parse(response.json()).birthday).toBeNull();
  });

  it("creates the member without an account, whatever the body says", async () => {
    const response = await post({ ...body(), role: "admin", user: { id: "1", role: "admin" } });
    expect(response.statusCode).toBe(201);
    expect(memberResponse.parse(response.json()).user).toBeNull();
  });

  it("works for a trainer too", async () => {
    const trainer = await loggedInAs(app.db, orgId, "trainer");
    expect((await post(body(), trainer)).statusCode).toBe(201);
  });

  it("answers VALIDATION_ERROR for a body that is not JSON", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/members",
      payload: "{bad",
      headers: { ...headers, "content-type": "application/json" },
    });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("rejects a birthday before 1900", async () => {
    expect((await post({ ...body(), birthday: "0000-01-01" })).statusCode).toBe(400);
  });

  it("rejects an invalid body", async () => {
    const response = await post({ ...body(), birthday: "1.5.1990" });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("rejects a minor without guardians", async () => {
    const response = await post({ ...body(), birthday: "2020-01-01" });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("answers CONFLICT for a tax number that is already used", async () => {
    const payload = { ...body(), taxNumber: "01234567890" };
    await post(payload);
    const response = await post(payload);
    expect(response.statusCode).toBe(409);
    expect(errorResponse.parse(response.json()).code).toBe("CONFLICT");
  });

  it("answers NOT_FOUND for an id that is not a number", async () => {
    const response = await post({ ...body(), guardians: [{ kind: "existing", guardianId: "abc" }] });
    expect(response.statusCode).toBe(404);
    expect(errorResponse.parse(response.json()).code).toBe("NOT_FOUND");
  });

  it("answers UNAUTHORIZED without a session", async () => {
    const response = await app.inject({ method: "POST", url: "/members", payload: body() });
    expect(response.statusCode).toBe(401);
    expect(errorResponse.parse(response.json()).code).toBe("UNAUTHORIZED");
  });
});

describe("GET /members", () => {
  it("lists members, including the logged-in admin", async () => {
    await post(body());
    const response = await app.inject({ method: "GET", url: "/members?page=1&pageSize=10", headers });
    expect(response.statusCode).toBe(200);
    expect(listMembersResponse.parse(response.json())).toMatchObject({ total: 2, page: 1, pageSize: 10 });
  });

  it("finds members by name, surname or email", async () => {
    await post(body());
    await post({ ...body(), name: "Ana", surname: "Horvat", email: "ana@primjer.hr" });
    const response = await app.inject({ method: "GET", url: "/members?search=horvat%20ANA", headers });
    expect(response.statusCode).toBe(200);
    const found = listMembersResponse.parse(response.json());
    expect(found.total).toBe(1);
    expect(found.items[0]?.email).toBe("ana@primjer.hr");
  });

  it("rejects a search that is too long", async () => {
    const response = await app.inject({ method: "GET", url: `/members?search=${"a".repeat(101)}`, headers });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("rejects an invalid page size", async () => {
    const response = await app.inject({ method: "GET", url: "/members?pageSize=1000", headers });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("answers UNAUTHORIZED without a session", async () => {
    const response = await app.inject({ method: "GET", url: "/members" });
    expect(response.statusCode).toBe(401);
  });
});

describe("logged out", () => {
  it("answers UNAUTHORIZED before looking at an invalid body", async () => {
    const response = await app.inject({ method: "POST", url: "/members", payload: {} });
    expect(response.statusCode).toBe(401);
  });
});

describe("PUT /members/:id and GET /members/:id", () => {
  it("edits a member and returns it", async () => {
    const created = memberResponse.parse((await post(body())).json());
    const response = await app.inject({
      method: "PUT",
      url: `/members/${created.id}`,
      payload: { name: "Mario", surname: "Babić", birthday: "1990-05-01", phone: "+385 91 111 2222" },
      headers,
    });
    expect(response.statusCode).toBe(200);
    expect(memberResponse.parse(response.json())).toMatchObject({ name: "Mario", phone: "+385 91 111 2222" });

    const fetched = await app.inject({ method: "GET", url: `/members/${created.id}`, headers });
    expect(memberResponse.parse(fetched.json()).name).toBe("Mario");
  });

  it("rejects an invalid edit", async () => {
    const created = memberResponse.parse((await post(body())).json());
    const response = await app.inject({
      method: "PUT",
      url: `/members/${created.id}`,
      payload: { name: "", surname: "Babić", birthday: "1990-05-01" },
      headers,
    });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("answers NOT_FOUND for an unknown member", async () => {
    const response = await app.inject({ method: "GET", url: "/members/999999", headers });
    expect(response.statusCode).toBe(404);
  });

  it("answers EMAIL_TAKEN when a linked member gets an email another account logs in with", async () => {
    const { memberId } = await createLoginMember(app.db, orgId, "trainer");
    const response = await app.inject({
      method: "PUT",
      url: `/members/${memberId}`,
      // The admin who is logged in uses admin@example.com.
      payload: { name: "Test", surname: "trainer", birthday: "1990-01-01", email: "admin@example.com" },
      headers,
    });
    expect(response.statusCode).toBe(409);
    expect(errorResponse.parse(response.json()).code).toBe("EMAIL_TAKEN");
  });
});

describe("DELETE /members/:id", () => {
  const archive = (memberId: string) => app.inject({ method: "DELETE", url: `/members/${memberId}`, headers });

  it("archives a member, who then answers NOT_FOUND", async () => {
    const created = memberResponse.parse((await post(body())).json());
    expect((await archive(created.id)).statusCode).toBe(204);
    expect((await app.inject({ method: "GET", url: `/members/${created.id}`, headers })).statusCode).toBe(404);
  });

  it("answers NOT_FOUND for an id that is not a number", async () => {
    const response = await archive("abc");
    expect(response.statusCode).toBe(404);
    expect(errorResponse.parse(response.json()).code).toBe("NOT_FOUND");
  });

  it("answers UNAUTHORIZED without a session", async () => {
    expect((await app.inject({ method: "DELETE", url: "/members/1" })).statusCode).toBe(401);
  });

  it("refuses a trainer, who can still edit the member", async () => {
    const created = memberResponse.parse((await post(body())).json());
    const trainer = await loggedInAs(app.db, orgId, "trainer");
    const response = await app.inject({ method: "DELETE", url: `/members/${created.id}`, headers: trainer });
    expect(response.statusCode).toBe(403);
    expect(errorResponse.parse(response.json()).code).toBe("FORBIDDEN");
    const edit = await app.inject({
      method: "PUT",
      url: `/members/${created.id}`,
      payload: { name: "Mario", surname: "Babić", birthday: "1990-05-01" },
      headers: trainer,
    });
    expect(edit.statusCode).toBe(200);
  });
});

describe("PUT /members/:id/new", () => {
  const setNew = (memberId: string, payload: object, as = headers) =>
    app.inject({ method: "PUT", url: `/members/${memberId}/new`, payload, headers: as });

  it("sets and removes the badge, logging each change", async () => {
    const created = memberResponse.parse((await post(body())).json());
    expect(created.isNew).toBe(false);
    expect((await setNew(created.id, { isNew: true })).statusCode).toBe(204);
    expect((await app.db.member.findUniqueOrThrow({ where: { id: Number(created.id) } })).isNew).toBe(true);
    const read = await app.inject({ method: "GET", url: `/members/${created.id}`, headers });
    expect(memberResponse.parse(read.json()).isNew).toBe(true);
    // Setting it again changes nothing and logs nothing.
    expect((await setNew(created.id, { isNew: true })).statusCode).toBe(204);
    expect((await setNew(created.id, { isNew: false })).statusCode).toBe(204);
    expect((await app.db.member.findUniqueOrThrow({ where: { id: Number(created.id) } })).isNew).toBe(false);

    const events = await app.db.auditEvent.findMany({
      where: { action: "member_new_set", memberId: Number(created.id) },
      orderBy: { id: "asc" },
      select: { changes: true },
    });
    expect(events.map((event) => event.changes)).toEqual([
      { isNew: { from: false, to: true } },
      { isNew: { from: true, to: false } },
    ]);
  });

  it("lets a trainer set it", async () => {
    const created = memberResponse.parse((await post(body())).json());
    const trainer = await loggedInAs(app.db, orgId, "trainer");
    expect((await setNew(created.id, { isNew: true }, trainer)).statusCode).toBe(204);
  });

  it("answers VALIDATION_ERROR without a boolean", async () => {
    const created = memberResponse.parse((await post(body())).json());
    const response = await setNew(created.id, { isNew: "yes" });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("answers NOT_FOUND for a missing member", async () => {
    expect((await setNew("999999", { isNew: true })).statusCode).toBe(404);
  });
});

describe("GET /members?unpaid=true", () => {
  // December 2026 is the first month that counts, so the test runs in January.
  const december = new Date("2026-12-01T00:00:00.000Z");

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists only members with an unpaid past month", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-15T12:00:00.000Z"), toFake: ["Date"] });
    const created = async (name: string) => memberResponse.parse((await post({ ...body(), name })).json()).id;
    const ana = await created("Ana");
    const ivo = await created("Ivo");
    await created("Luka");
    const subscription = await createSubscription(
      app.db,
      systemActor(Number(orgId)),
      { billing: "monthly", name: "Adults 2x", sessionsPerWeek: 2, price: 5000 },
    );
    const month = (memberId: string, paid: boolean) => ({
      memberId: Number(memberId),
      month: december,
      subscriptionId: Number(subscription.id),
      subscriptionPrice: 5000,
      subscriptionSessionsPerWeek: 2,
      paid,
    });
    await app.db.memberMonth.createMany({ data: [month(ana, false), month(ivo, true)] });
    await putOnRoster(december, [ana, ivo]);

    const response = await app.inject({ method: "GET", url: "/members?unpaid=true", headers });
    expect(response.statusCode).toBe(200);
    expect(listMembersResponse.parse(response.json()).items.map((member) => member.id)).toEqual([ana]);

    const all = await app.inject({ method: "GET", url: "/members", headers });
    expect(listMembersResponse.parse(all.json()).total).toBeGreaterThanOrEqual(3);
  });

  it("answers FORBIDDEN for a trainer", async () => {
    const trainer = await loggedInAs(app.db, orgId, "trainer");
    const response = await app.inject({ method: "GET", url: "/members?unpaid=true", headers: trainer });
    expect(response.statusCode).toBe(403);
    expect(errorResponse.parse(response.json()).code).toBe("FORBIDDEN");
  });

  it("rejects a filter value that is not true or false", async () => {
    const response = await app.inject({ method: "GET", url: "/members?unpaid=maybe", headers });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });
});

describe("POST /members/import", () => {
  const rows = [{ name: "Lovro", surname: "Golub", birthday: "2016-04-02", guardianName: "Iva Golub" }];
  const postImport = (payload: object, as = headers) =>
    app.inject({ method: "POST", url: "/members/import", payload, headers: as });

  it("imports members for an admin", async () => {
    const response = await postImport({ rows, dryRun: false });
    expect(response.statusCode).toBe(200);
    expect(importMembersResponse.parse(response.json())).toEqual({
      imported: true,
      rows: [{ status: "create", problems: [] }],
    });
  });

  it("rejects a row with an invalid birthday", async () => {
    const response = await postImport({ rows: [{ ...rows[0], birthday: "2.4.2016." }], dryRun: true });
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("rejects an empty import", async () => {
    expect((await postImport({ rows: [], dryRun: true })).statusCode).toBe(400);
  });

  it("is for admins only", async () => {
    const trainer = await loggedInAs(app.db, orgId, "trainer");
    expect((await postImport({ rows, dryRun: true }, trainer)).statusCode).toBe(403);
  });

  it("answers 401 when logged out", async () => {
    expect((await app.inject({ method: "POST", url: "/members/import", payload: {} })).statusCode).toBe(401);
  });
});

describe("/members/:id/discount", () => {
  const url = (id: string) => `/members/${id}/discount`;
  const get = (id: string, as = headers) => app.inject({ method: "GET", url: url(id), headers: as });
  const put = (id: string, payload: object, as = headers) => app.inject({ method: "PUT", url: url(id), payload, headers: as });
  let family: { id: string; name: string; percent: number };

  beforeEach(async () => {
    const { id, name, percent } = await createDiscount(app.db, systemActor(Number(orgId)), { name: "Family", percent: 20 });
    family = { id, name, percent };
  });

  it("lets an admin set, read and clear it", async () => {
    const { id } = memberResponse.parse((await post(body())).json());
    expect(memberDiscountResponse.parse((await get(id)).json())).toEqual({ discount: null });
    expect((await put(id, { discountId: family.id })).statusCode).toBe(204);
    expect(memberDiscountResponse.parse((await get(id)).json())).toEqual({ discount: family });
    expect((await put(id, { discountId: null })).statusCode).toBe(204);
    expect(memberDiscountResponse.parse((await get(id)).json())).toEqual({ discount: null });
  });

  it("is hidden from a trainer, also on the member and in their history", async () => {
    const { id } = memberResponse.parse((await post(body())).json());
    await put(id, { discountId: family.id });
    const trainer = await loggedInAs(app.db, orgId, "trainer");
    expect((await get(id, trainer)).statusCode).toBe(403);
    expect((await put(id, { discountId: null }, trainer)).statusCode).toBe(403);

    const subscription = await createSubscription(app.db, systemActor(Number(orgId)), {
      billing: "monthly",
      name: "Kids 2x",
      sessionsPerWeek: 2,
      price: 4500,
    });
    await app.db.memberMonth.create({
      data: {
        memberId: Number(id),
        month: new Date("2026-12-01"),
        subscriptionId: Number(subscription.id),
        subscriptionPrice: 4500,
        subscriptionSessionsPerWeek: 2,
        discountPercent: 20,
      },
    });
    await putOnRoster(new Date("2026-12-01"), [id]);
    const historyAs = async (as: typeof headers) =>
      memberHistoryResponse.parse((await app.inject({ method: "GET", url: `/members/${id}/history`, headers: as })).json());
    expect((await historyAs(trainer)).months[0]?.subscription).toMatchObject({ discountPercent: null, amount: 3600 });
    expect((await historyAs(headers)).months[0]?.subscription).toMatchObject({ discountPercent: 20, amount: 3600 });
    expect((await app.inject({ method: "GET", url: `/members/${id}`, headers: trainer })).body).not.toContain("Family");
  });

  it("rejects a body without a discount id", async () => {
    const { id } = memberResponse.parse((await post(body())).json());
    const response = await put(id, {});
    expect(response.statusCode).toBe(400);
    expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
  });

  it("answers NOT_FOUND for an unknown member or discount, or one of another club", async () => {
    const otherOrg = await createOrg(app.db, "Other club");
    const other = await createClubMember(app.db, otherOrg, "other@example.com");
    const theirs = await createDiscount(app.db, systemActor(Number(otherOrg)), { name: "Family", percent: 50 });
    for (const id of ["999999", "abc", String(other.memberId)]) {
      expect((await get(id)).statusCode).toBe(404);
      expect((await put(id, { discountId: family.id })).statusCode).toBe(404);
    }
    const { id } = memberResponse.parse((await post(body())).json());
    for (const discountId of ["999999", "abc", theirs.id]) {
      expect((await put(id, { discountId })).statusCode).toBe(404);
    }
    expect(memberDiscountResponse.parse((await get(id)).json())).toEqual({ discount: null });
  });

  it("answers UNAUTHORIZED without a session", async () => {
    expect((await get("1", LOGGED_OUT)).statusCode).toBe(401);
    expect((await put("1", { discountId: null }, LOGGED_OUT)).statusCode).toBe(401);
  });
});

describe("GET /members/:id/history", () => {
  const TODAY = "2026-12-16";
  const history = (id: string, as = headers) => app.inject({ method: "GET", url: `/members/${id}/history`, headers: as });

  it("lists the member's groups and months with subscription, payment and attendance", async () => {
    const actor = systemActor(Number(orgId));
    const owner = await createLoginMember(app.db, orgId, "trainer", "owner@example.com");
    const group = await createGroup(app.db, actor, {
      ownerId: String(owner.userId),
      days: ["monday"],
      from: "18:00",
      to: "19:00",
      ageFrom: 7,
      ageTo: null,
      maxMembers: null,
    });
    const member = memberResponse.parse((await post(body())).json());
    await addGroupMember(app.db, actor, group.id, member.id, TODAY);
    const first = await addTrainingSession(app.db, actor, group.id, "2026-12-07", TODAY);
    await addTrainingSession(app.db, actor, group.id, "2026-12-14", TODAY);
    await markAttendance(app.db, actor, { groupId: group.id, sessionId: first.id, memberId: member.id }, TODAY);
    const subscription = await createSubscription(app.db, actor, { billing: "monthly", name: "Kids 2x", sessionsPerWeek: 2, price: 4500 });
    const target = { groupId: group.id, month: "2026-12", memberId: member.id };
    await setMonthSubscription(app.db, actor, target, subscription.id);
    await setMonthPaid(app.db, actor, target, true);
    await setMonthComment(app.db, actor, target, "Borrowed shoes");

    const response = await history(member.id);
    expect(response.statusCode).toBe(200);
    const historyGroup = {
      id: group.id,
      owner: { id: String(owner.userId), name: "Test", surname: "trainer" },
      days: ["monday"],
      from: "18:00",
      to: "19:00",
      ageFrom: 7,
      ageTo: null,
      archived: false,
    };
    expect(memberHistoryResponse.parse(response.json())).toEqual({
      groups: [historyGroup],
      months: [
        {
          month: "2026-12",
          subscription: { id: subscription.id, billing: "monthly", name: "Kids 2x", sessionsPerWeek: 2, price: 4500, days: null, discountPercent: 0, amount: 4500 },
          paid: true,
          paidAmount: 4500,
          waived: false,
          waivedReason: null,
          comment: "Borrowed shoes",
          groups: [{ group: historyGroup, sessions: 2, attended: 1 }],
        },
      ],
    });

    // A month before December 2026 stays in the database but is not listed.
    await createMonthSessions(app.db, actor, group.id, "2026-11", "2026-11-01");
    expect(await app.db.memberMonth.count({ where: { memberId: Number(member.id) } })).toBe(2);
    const listed = memberHistoryResponse.parse((await history(member.id)).json());
    expect(listed.months.map((row) => row.month)).toEqual(["2026-12"]);

    // An archived group leaves the current groups but stays in the months.
    await archiveGroup(app.db, actor, group.id, new Date(), TODAY);
    const after = memberHistoryResponse.parse((await history(member.id)).json());
    expect(after.groups).toEqual([]);
    expect(after.months[0]?.groups[0]?.group.archived).toBe(true);
  });

  it("is empty for a member who was never on a roster", async () => {
    const member = memberResponse.parse((await post(body())).json());
    expect(memberHistoryResponse.parse((await history(member.id)).json())).toEqual({ groups: [], months: [] });
  });

  it("answers NOT_FOUND for an unknown member or one of another club", async () => {
    const otherOrg = await createOrg(app.db, "Other club");
    const other = await createClubMember(app.db, otherOrg, "other@example.com");
    for (const id of ["999999", "abc", String(other.memberId)]) {
      const response = await history(id);
      expect(response.statusCode).toBe(404);
      expect(errorResponse.parse(response.json()).code).toBe("NOT_FOUND");
    }
  });

  it("answers UNAUTHORIZED without a session", async () => {
    expect((await history("1", LOGGED_OUT)).statusCode).toBe(401);
  });
});

describe("PUT /members/:id/months/:month/paid and /waived", () => {
  const december = new Date("2026-12-01");
  const setPaid = (id: string, month: string, payload: object, as = headers) =>
    app.inject({ method: "PUT", url: `/members/${id}/months/${month}/paid`, payload, headers: as });

  const unpaidMember = async (org: string) => {
    const { memberId } = await createClubMember(app.db, org, `${org}@example.com`);
    const subscription = await createSubscription(app.db, systemActor(Number(org)), {
      billing: "monthly",
      name: "Kids 2x",
      sessionsPerWeek: 2,
      price: 4500,
    });
    await app.db.memberMonth.create({
      data: { memberId, month: december, subscriptionId: Number(subscription.id), subscriptionPrice: 4500 },
    });
    await putOnRoster(december, [String(memberId)]);
    return String(memberId);
  };
  const isPaid = async (id: string) =>
    (await app.db.memberMonth.findFirstOrThrow({ where: { memberId: Number(id) } })).paid;

  it("marks the month paid", async () => {
    const id = await unpaidMember(orgId);
    expect((await setPaid(id, "2026-12", { paid: true })).statusCode).toBe(204);
    expect(await isPaid(id)).toBe(true);
  });

  it("rejects an invalid month or body", async () => {
    for (const response of [await setPaid("1", "2026-13", { paid: true }), await setPaid("1", "2026-12", {})]) {
      expect(response.statusCode).toBe(400);
      expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
    }
  });

  it("is for admins only", async () => {
    const id = await unpaidMember(orgId);
    const trainer = await loggedInAs(app.db, orgId, "trainer");
    expect((await setPaid(id, "2026-12", { paid: true }, trainer)).statusCode).toBe(403);
    expect((await setPaid(id, "2026-12", { paid: true }, LOGGED_OUT)).statusCode).toBe(401);
    expect(await isPaid(id)).toBe(false);
  });

  it("answers NOT_FOUND for a member of another club", async () => {
    const id = await unpaidMember(await createOrg(app.db, "Other club"));
    expect((await setPaid(id, "2026-12", { paid: true })).statusCode).toBe(404);
    expect(await isPaid(id)).toBe(false);
  });

  const setWaived = (id: string, payload: object, as = headers) =>
    app.inject({ method: "PUT", url: `/members/${id}/months/2026-12/waived`, payload, headers: as });

  it("waives the month with a reason", async () => {
    const id = await unpaidMember(orgId);
    expect((await setWaived(id, { waived: true, reason: " Injury " })).statusCode).toBe(204);
    expect(await app.db.memberMonth.findFirst({ where: { memberId: Number(id) } })).toMatchObject({
      waived: true,
      waivedReason: "Injury",
    });
  });

  it("rejects a waiver without the field or with too long a reason", async () => {
    for (const payload of [{ reason: null }, { waived: true, reason: "x".repeat(201) }]) {
      const response = await setWaived("1", payload);
      expect(response.statusCode).toBe(400);
      expect(errorResponse.parse(response.json()).code).toBe("VALIDATION_ERROR");
    }
  });

  it("lets only the club's admins waive", async () => {
    const id = await unpaidMember(orgId);
    const waiver = { waived: true, reason: null };
    expect((await setWaived(id, waiver, await loggedInAs(app.db, orgId, "trainer"))).statusCode).toBe(403);
    const otherOrg = await createOrg(app.db, "Other club");
    const { userId } = await createLoginMember(app.db, otherOrg, "admin", "other-admin@example.com");
    const other = await authHeaders(app.db, userId);
    expect((await setWaived(id, waiver, other)).statusCode).toBe(404);
  });
});

describe("GET /members/archived and POST /members/:id/erase", () => {
  const archived = (as = headers) => app.inject({ method: "GET", url: "/members/archived", headers: as });
  const erase = (id: string, as = headers) => app.inject({ method: "POST", url: `/members/${id}/erase`, headers: as });
  const archivedMember = async (org: string) => {
    const { memberId } = await createClubMember(app.db, org);
    await app.db.member.update({ where: { id: memberId }, data: { deletedAt: new Date() } });
    return String(memberId);
  };

  it("lists an archived member and erases their data", async () => {
    const id = await archivedMember(orgId);
    const response = await archived();
    expect(response.statusCode).toBe(200);
    expect(listArchivedMembersResponse.parse(response.json()).items).toMatchObject([
      { id, name: "Test", owed: 0, hasAccount: false },
    ]);
    expect((await erase(id)).statusCode).toBe(204);
    expect(listArchivedMembersResponse.parse((await archived()).json()).items).toEqual([]);
  });

  it("answers NOT_FOUND for an id that is not one, and for an active member", async () => {
    const { memberId } = await createClubMember(app.db, orgId);
    for (const id of ["not-an-id", String(memberId)]) {
      const response = await erase(id);
      expect(response.statusCode).toBe(404);
      expect(errorResponse.parse(response.json()).code).toBe("NOT_FOUND");
    }
  });

  it("is for the club's admins only", async () => {
    const id = await archivedMember(orgId);
    const trainer = await loggedInAs(app.db, orgId, "trainer");
    expect((await archived(trainer)).statusCode).toBe(403);
    expect((await erase(id, trainer)).statusCode).toBe(403);
    expect((await erase(id, LOGGED_OUT)).statusCode).toBe(401);
    const otherOrg = await createOrg(app.db, "Other club");
    const { userId } = await createLoginMember(app.db, otherOrg, "admin", "other-admin@example.com");
    const other = await authHeaders(app.db, userId);
    expect((await erase(id, other)).statusCode).toBe(404);
    expect(listArchivedMembersResponse.parse((await archived(other)).json()).items).toEqual([]);
  });
});
