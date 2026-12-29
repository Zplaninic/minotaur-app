import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClubMember, createLoginMember, createOrg, resetDb } from "../../test/db.js";
import { prisma } from "../db/client.js";
import { createMonthSessions, setMonthPaid, setMonthSubscription } from "./attendance.js";
import { listAuditEvents, systemActor, type Actor } from "./audit.js";
import { addGroupMember, createGroup } from "./groups.js";
import { getMemberHistory } from "./memberHistory.js";
import { setMemberDiscount } from "./members.js";
import { createSubscription, getSubscriptionSummary, listOverduePayments } from "./subscriptions.js";

const TODAY = "2027-01-15";
const discount = { discountPercent: 20, discountDescription: "Second child" };

let actor: Actor;
let groupId: string;
let memberId: string;
let subscriptionId: string;

// A member with a 45 euro subscription in December and January.
beforeEach(async () => {
  await resetDb(prisma);
  const orgId = await createOrg(prisma);
  actor = systemActor(Number(orgId));
  groupId = (
    await createGroup(prisma, actor, {
      ownerId: String((await createLoginMember(prisma, orgId, "trainer")).userId),
      days: ["monday"],
      from: "18:00",
      to: "19:00",
      ageFrom: null,
      ageTo: null,
      maxMembers: null,
    })
  ).id;
  memberId = String((await createClubMember(prisma, orgId)).memberId);
  await addGroupMember(prisma, actor, groupId, memberId, "2026-12-01");
  subscriptionId = (
    await createSubscription(prisma, actor, { billing: "monthly", name: "Kids 2x", sessionsPerWeek: 2, price: 4500 })
  ).id;
  await createMonthSessions(prisma, actor, groupId, "2026-12", "2026-12-01");
  await setMonthSubscription(prisma, actor, { groupId, month: "2026-12", memberId }, subscriptionId);
  await createMonthSessions(prisma, actor, groupId, "2027-01", TODAY);
});

afterAll(async () => {
  await prisma.$disconnect();
});

// [month, percent, amount], newest first.
const months = async () =>
  (await getMemberHistory(prisma, actor.orgId, memberId, { withDiscounts: true })).months.map((row) => [
    row.month,
    row.subscription?.discountPercent,
    row.subscription?.amount,
  ]);

describe("setMemberDiscount", () => {
  it("changes the current month and later ones, also when paid, but no past month", async () => {
    await createMonthSessions(prisma, actor, groupId, "2027-02", TODAY);
    await setMonthPaid(prisma, actor, { groupId, month: "2027-01", memberId }, true);

    await setMemberDiscount(prisma, actor, memberId, discount, TODAY);

    expect(await months()).toEqual([
      ["2027-02", 20, 3600],
      ["2027-01", 20, 3600],
      ["2026-12", 0, 4500],
    ]);
    expect(await getSubscriptionSummary(prisma, actor.orgId, "2027-01")).toMatchObject({ expected: 3600, collected: 3600 });
  });

  it("carries over to months created later, and shows in what is overdue", async () => {
    await setMemberDiscount(prisma, actor, memberId, discount, TODAY);
    await createMonthSessions(prisma, actor, groupId, "2027-02", TODAY);

    expect((await months())[0]).toEqual(["2027-02", 20, 3600]);
    expect((await listOverduePayments(prisma, actor.orgId, "2027-02-10")).total).toBe(4500 + 3600);
  });

  it("stays when the month's subscription changes", async () => {
    await setMemberDiscount(prisma, actor, memberId, discount, TODAY);
    const other = await createSubscription(prisma, actor, {
      billing: "monthly",
      name: "Kids 3x",
      sessionsPerWeek: 3,
      price: 6000,
    });
    await setMonthSubscription(prisma, actor, { groupId, month: "2027-01", memberId }, other.id);
    expect((await months())[0]).toEqual(["2027-01", 20, 4800]);
  });

  it("logs the percent, but not the description's text, and only real changes", async () => {
    await setMemberDiscount(prisma, actor, memberId, discount, TODAY);
    await setMemberDiscount(prisma, actor, memberId, discount, TODAY);
    const { items } = await listAuditEvents(prisma, actor.orgId, { action: "member_discount_set", limit: 10 });
    expect(items.map((event) => event.changes)).toEqual([
      { discountPercent: { from: 0, to: 20 }, discountDescription: { changed: true } },
    ]);
  });
});
