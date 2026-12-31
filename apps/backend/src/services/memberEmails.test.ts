import type { MemberEmailsQuery } from "@repo/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createLoginMember, createOrg, resetDb } from "../../test/db.js";
import { prisma } from "../db/client.js";
import { createMonthSessions, getGroupAttendance, markAttendance } from "./attendance.js";
import { setMonthSubscription } from "./memberMonths.js";
import { setMonthPaid } from "./payments.js";
import { systemActor, type Actor } from "./audit.js";
import { addGroupMember, createGroup } from "./groups.js";
import { listMemberEmails } from "./memberEmails.js";
import { archiveMember, createMember } from "./members.js";
import { createSubscription } from "./subscriptions.js";

const TODAY = "2027-01-18";
const DECEMBER = "2026-12";
const JANUARY = "2027-01";

let actor: Actor;
let trainerId: string;
let kidsId: string;
let mondays: string;
let tuesdays: string;

const newGroup = async (day: "monday" | "tuesday") =>
  (
    await createGroup(prisma, actor, {
      ownerId: trainerId,
      days: [day],
      from: "17:00",
      to: "18:00",
      ageFrom: null,
      ageTo: null,
      maxMembers: null,
    })
  ).id;

type Contacts = { own?: string; guardians?: (string | undefined)[] };

const newMember = async (name: string, groupIds: string[], { own, guardians = [] }: Contacts): Promise<string> => {
  const { id } = await createMember(
    prisma,
    actor,
    {
      name,
      surname: "Test",
      email: own,
      guardians: guardians.map((email) => ({ kind: "new" as const, name: "Parent", email })),
    },
    TODAY,
  );
  for (const groupId of groupIds) {
    await addGroupMember(prisma, actor, groupId, id, "2026-12-01");
  }
  return id;
};

const subscribe = (memberId: string, groupId: string, month: string, subscriptionId = kidsId) =>
  setMonthSubscription(prisma, actor, { groupId, month, memberId }, subscriptionId);

const startMonths = async () => {
  for (const groupId of [mondays, tuesdays]) {
    await createMonthSessions(prisma, actor, groupId, DECEMBER, "2026-12-01");
    await createMonthSessions(prisma, actor, groupId, JANUARY, TODAY);
  }
};

const collect = (query: MemberEmailsQuery) => listMemberEmails(prisma, actor.orgId, query, TODAY);
const emailsOf = async (query: MemberEmailsQuery) => (await collect(query)).emails;

beforeEach(async () => {
  await resetDb(prisma);
  const orgId = await createOrg(prisma);
  actor = systemActor(Number(orgId));
  trainerId = String((await createLoginMember(prisma, orgId, "trainer")).userId);
  mondays = await newGroup("monday");
  tuesdays = await newGroup("tuesday");
  kidsId = (await createSubscription(prisma, actor, { billing: "monthly", name: "Kids", sessionsPerWeek: 2, price: 4500 })).id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("recipients", () => {
  it("takes every guardian's email, or the member's own when no guardian has one", async () => {
    await newMember("Ana", [mondays], { own: "ana@example.com", guardians: ["mum@example.com", "dad@example.com"] });
    await newMember("Boris", [mondays], { own: "boris@example.com", guardians: [undefined] });
    const cvita = await newMember("Cvita", [mondays], {});
    await startMonths();
    expect(await collect({ payment: "all", month: JANUARY })).toEqual({
      memberCount: 3,
      emails: ["boris@example.com", "dad@example.com", "mum@example.com"],
      membersWithoutEmail: [{ id: cvita, name: "Cvita", surname: "Test" }],
    });
  });

  it("lists an email siblings share once, whatever its case", async () => {
    await newMember("Ana", [mondays], { guardians: ["mum@example.com"] });
    const boris = await newMember("Boris", [tuesdays], { guardians: ["other@example.com"] });
    await prisma.guardian.updateMany({
      where: { members: { some: { memberId: Number(boris) } } },
      data: { email: " Mum@Example.com " },
    });
    await startMonths();
    expect(await collect({ payment: "all", month: JANUARY })).toMatchObject({ memberCount: 2, emails: ["mum@example.com"] });
  });
});

describe("filters", () => {
  // Ana trains on Mondays, Boris on Tuesdays, Cvita on both days.
  let ana: string;
  let boris: string;
  let cvita: string;

  beforeEach(async () => {
    ana = await newMember("Ana", [mondays], { own: "ana@example.com" });
    boris = await newMember("Boris", [tuesdays], { own: "boris@example.com" });
    cvita = await newMember("Cvita", [mondays, tuesdays], { own: "cvita@example.com" });
    await startMonths();
  });

  it("takes a month's roster, of all groups or one", async () => {
    expect(await emailsOf({ payment: "all", month: DECEMBER })).toEqual(["ana@example.com", "boris@example.com", "cvita@example.com"]);
    expect(await emailsOf({ payment: "all", month: DECEMBER, groupId: mondays })).toEqual(["ana@example.com", "cvita@example.com"]);
    expect(await emailsOf({ payment: "all", month: "2027-02" })).toEqual([]);
  });

  it("combines unpaid with a group, leaving out who paid or has no subscription", async () => {
    await subscribe(ana, mondays, JANUARY);
    await subscribe(cvita, mondays, JANUARY);
    expect(await emailsOf({ payment: "unpaid", month: JANUARY })).toEqual(["ana@example.com", "cvita@example.com"]);
    expect(await emailsOf({ payment: "unpaid", month: JANUARY, groupId: tuesdays })).toEqual(["cvita@example.com"]);
    await setMonthPaid(prisma, actor, { groupId: mondays, month: JANUARY, memberId: cvita }, true);
    expect(await emailsOf({ payment: "unpaid", month: JANUARY })).toEqual(["ana@example.com"]);
    expect(await emailsOf({ payment: "unpaid", month: JANUARY, groupId: tuesdays })).toEqual([]);
  });

  it("counts a daily subscription as unpaid only once the member came", async () => {
    const daily = await createSubscription(prisma, actor, { billing: "daily", name: "Day", sessionsPerWeek: null, price: 800 });
    await subscribe(ana, mondays, JANUARY, daily.id);
    expect(await emailsOf({ payment: "unpaid", month: JANUARY })).toEqual([]);
    const { sessions } = await getGroupAttendance(prisma, actor.orgId, mondays, JANUARY);
    await markAttendance(prisma, actor, { groupId: mondays, sessionId: sessions[0]?.id ?? "", memberId: ana }, TODAY);
    expect(await emailsOf({ payment: "unpaid", month: JANUARY })).toEqual(["ana@example.com"]);
  });

  it("takes unpaid past months, not the current one, by the group trained in then", async () => {
    await subscribe(ana, mondays, DECEMBER);
    await subscribe(boris, tuesdays, JANUARY);
    expect(await emailsOf({ payment: "overdue" })).toEqual(["ana@example.com"]);
    expect(await emailsOf({ payment: "overdue", groupId: mondays })).toEqual(["ana@example.com"]);
    expect(await emailsOf({ payment: "overdue", groupId: tuesdays })).toEqual([]);
  });

  it("matches nobody in a group when nobody owes", async () => {
    expect(await collect({ payment: "overdue", groupId: mondays })).toEqual({ memberCount: 0, emails: [], membersWithoutEmail: [] });
  });

  it("leaves out archived members", async () => {
    await subscribe(ana, mondays, JANUARY);
    await archiveMember(prisma, actor, ana, new Date(`${TODAY}T12:00:00.000Z`), TODAY);
    expect(await emailsOf({ payment: "all", month: JANUARY })).not.toContain("ana@example.com");
    expect(await emailsOf({ payment: "unpaid", month: JANUARY })).toEqual([]);
  });

  it("keeps other orgs apart", async () => {
    const other = Number(await createOrg(prisma, "Other club"));
    expect(await listMemberEmails(prisma, other, { payment: "all", month: JANUARY }, TODAY)).toMatchObject({ memberCount: 0, emails: [] });
    await expect(
      listMemberEmails(prisma, other, { payment: "all", month: JANUARY, groupId: mondays }, TODAY),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
