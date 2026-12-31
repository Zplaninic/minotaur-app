import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClubMember, createLoginMember, createOrg, resetDb } from "../../test/db.js";
import { prisma } from "../db/client.js";
import { createMonthSessions } from "./attendance.js";
import { setMonthSubscription } from "./memberMonths.js";
import { setMonthPaid } from "./payments.js";
import { listAuditEvents, systemActor, type Actor } from "./audit.js";
import { createDiscount, updateDiscount } from "./discounts.js";
import { addGroupMember, createGroup } from "./groups.js";
import { getMemberHistory } from "./memberHistory.js";
import { setMemberDiscount } from "./members.js";
import { createSubscription, getSubscriptionSummary, listOverduePayments } from "./subscriptions.js";

const TODAY = "2027-01-15";

let actor: Actor;
let groupId: string;
let memberId: string;
let subscriptionId: string;
let discount: { discountId: string };

// A member with a 45 euro subscription in December and January.
beforeEach(async () => {
  await resetDb(prisma);
  const orgId = await createOrg(prisma);
  actor = systemActor(Number(orgId));
  discount = { discountId: (await createDiscount(prisma, actor, { name: "Family", percent: 20 })).id };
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
    expect(await getSubscriptionSummary(prisma, actor.orgId, "2027-01")).toMatchObject({
      expected: 4500,
      collected: 4500,
      open: 0,
    });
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

  it("goes back to the full price from the current month when it is taken away", async () => {
    await setMemberDiscount(prisma, actor, memberId, discount, TODAY);
    await setMemberDiscount(prisma, actor, memberId, { discountId: null }, TODAY);
    expect((await months())[0]).toEqual(["2027-01", 0, 4500]);
  });

  it("logs the discount by name, and only real changes", async () => {
    await setMemberDiscount(prisma, actor, memberId, discount, TODAY);
    await setMemberDiscount(prisma, actor, memberId, discount, TODAY);
    const { items } = await listAuditEvents(prisma, actor.orgId, { action: "member_discount_set", limit: 10 });
    expect(items.map((event) => event.changes)).toEqual([
      { discount: { from: null, to: { kind: "discount", id: discount.discountId, name: "Family" } } },
    ]);
  });
});

describe("updateDiscount", () => {
  it("changes its members' current and later months, also when paid, but no past month", async () => {
    await setMemberDiscount(prisma, actor, memberId, discount, "2026-12-15");
    await setMonthPaid(prisma, actor, { groupId, month: "2027-01", memberId }, true);
    await createMonthSessions(prisma, actor, groupId, "2027-02", TODAY);

    await updateDiscount(prisma, actor, discount.discountId, { name: "Family", percent: 50 }, TODAY);

    expect(await months()).toEqual([
      ["2027-02", 50, 2250],
      ["2027-01", 50, 2250],
      ["2026-12", 20, 3600],
    ]);
  });

  it("leaves members with another discount or none alone", async () => {
    await updateDiscount(prisma, actor, discount.discountId, { name: "Family", percent: 50 }, TODAY);
    expect((await months())[0]).toEqual(["2027-01", 0, 4500]);

    const staff = await createDiscount(prisma, actor, { name: "Staff", percent: 10 });
    await setMemberDiscount(prisma, actor, memberId, { discountId: staff.id }, TODAY);
    await updateDiscount(prisma, actor, discount.discountId, { name: "Family", percent: 60 }, TODAY);
    expect((await months())[0]).toEqual(["2027-01", 10, 4050]);
  });

  it("logs what changed", async () => {
    await updateDiscount(prisma, actor, discount.discountId, { name: "Family", percent: 50 }, TODAY);
    const { items } = await listAuditEvents(prisma, actor.orgId, { action: "discount_updated", limit: 10 });
    expect(items).toMatchObject([{ discount: { name: "Family" }, changes: { percent: { from: 20, to: 50 } } }]);
  });
});
