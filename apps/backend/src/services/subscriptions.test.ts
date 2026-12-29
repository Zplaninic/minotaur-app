import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClubMember, createLoginMember, createOrg, resetDb } from "../../test/db.js";
import { prisma } from "../db/client.js";
import {
  createMonthSessions,
  getGroupAttendance,
  markAttendance,
  setMonthPaid,
  setMonthSubscription,
} from "./attendance.js";
import { systemActor, type Actor } from "./audit.js";
import { addGroupMember, createGroup } from "./groups.js";
import { getMemberHistory } from "./memberHistory.js";
import { archiveMember, listMembers } from "./members.js";
import {
  createSubscription,
  getSubscriptionSummary,
  listOverduePayments,
  listSubscriptions,
  updateSubscription,
} from "./subscriptions.js";

let actor: Actor;
let orgId: string;

beforeEach(async () => {
  await resetDb(prisma);
  orgId = await createOrg(prisma);
  actor = systemActor(Number(orgId));
});

afterAll(async () => {
  await prisma.$disconnect();
});

// Who the "unpaid" filter of the members list shows.
const unpaidMemberIds = async (today: string) =>
  (await listMembers(prisma, actor.orgId, { page: 1, pageSize: 100, unpaid: true }, today)).items.map((member) => member.id);

const kids = { billing: "monthly" as const, name: "Kids 2x", sessionsPerWeek: 2, price: 4500 };

describe("createSubscription", () => {
  it("stores the subscription and returns it with an opaque id", async () => {
    const created = await createSubscription(prisma, actor, kids);
    expect(created).toMatchObject({ ...kids, id: expect.any(String) });
  });

  it("rejects a name that is taken", async () => {
    await createSubscription(prisma, actor, kids);
    await expect(
      createSubscription(prisma, actor, { ...kids, sessionsPerWeek: 3 }),
    ).rejects.toMatchObject({ code: "P2002" });
  });
});

describe("listSubscriptions", () => {
  it("orders by sessions per week, then name", async () => {
    await createSubscription(prisma, actor, { billing: "monthly", name: "Adults 3x", sessionsPerWeek: 3, price: 6000 });
    await createSubscription(prisma, actor, kids);
    await createSubscription(prisma, actor, { billing: "monthly", name: "Adults 2x", sessionsPerWeek: 2, price: 5000 });

    const { items } = await listSubscriptions(prisma, actor.orgId);
    expect(items.map((item) => item.name)).toEqual(["Adults 2x", "Kids 2x", "Adults 3x"]);
  });
});

describe("updateSubscription", () => {
  it("replaces every field", async () => {
    const created = await createSubscription(prisma, actor, kids);
    const updated = await updateSubscription(
      prisma,
      actor,
      created.id,
      { billing: "monthly", name: "Kids 1x", sessionsPerWeek: 1, price: 3000 },
    );
    expect(updated).toMatchObject({ id: created.id, billing: "monthly", name: "Kids 1x", sessionsPerWeek: 1, price: 3000 });
  });

  it("keeps the type it was created with", async () => {
    const created = await createSubscription(prisma, actor, kids);
    await expect(
      updateSubscription(prisma, actor, created.id, { ...kids, billing: "daily", sessionsPerWeek: null }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("answers NOT_FOUND for an id that is not a database id", async () => {
    await expect(updateSubscription(prisma, actor, "abc", kids)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("fails for an unknown id", async () => {
    await expect(updateSubscription(prisma, actor, "999999", kids)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("payments", () => {
  const TODAY = "2027-01-18";
  let groupId: string;
  let adminId: string;
  let leo: string;
  let nora: string;
  let mia: string;

  // Leo and Nora have Kids 2x in December and January, Mia has none.
  beforeEach(async () => {
    adminId = String((await createLoginMember(prisma, orgId, "admin")).userId);
    const trainerId = String((await createLoginMember(prisma, orgId, "trainer")).userId);
    groupId = (
      await createGroup(prisma, actor, {
        ownerId: trainerId,
        days: ["monday"],
        from: "17:00",
        to: "18:00",
        ageFrom: null,
        ageTo: null,
        maxMembers: null,
      })
    ).id;
    const child = async (surname: string) => {
      const id = String((await createClubMember(prisma, orgId, `${surname}@example.com`)).memberId);
      await prisma.member.update({ where: { id: Number(id) }, data: { surname } });
      await addGroupMember(prisma, actor, groupId, id, "2026-12-01");
      return id;
    };
    leo = await child("Perić");
    nora = await child("Jurić");
    mia = await child("Novak");

    const kids = await createSubscription(prisma, actor, kids2x);
    await createMonthSessions(prisma, actor, groupId, "2026-12", "2026-12-01");
    for (const memberId of [leo, nora]) {
      await setMonthSubscription(prisma, actor, { groupId, month: "2026-12", memberId }, kids.id);
    }
    await createMonthSessions(prisma, actor, groupId, "2027-01", TODAY);
  });

  const kids2x = { billing: "monthly" as const, name: "Kids 2x", sessionsPerWeek: 2, price: 4500 };
  const pay = (memberId: string, month: string) => setMonthPaid(
    prisma,
    actor,
    { groupId, month, memberId },
    true,
  );

  describe("getSubscriptionSummary", () => {
    it("counts members with a subscription and sums the money", async () => {
      await pay(leo, "2026-12");
      const adults = await createSubscription(
        prisma,
        actor,
        { billing: "monthly", name: "Adults 3x", sessionsPerWeek: 3, price: 6000 },
      );
      await setMonthSubscription(prisma, actor, { groupId, month: "2026-12", memberId: mia }, adults.id);

      expect(await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).toEqual({
        month: "2026-12",
        members: 3,
        paid: 1,
        unpaid: 2,
        expected: 15000,
        collected: 4500,
        open: 10500,
        bySubscription: [
          { id: adults.id, name: "Adults 3x", members: 1, paid: 0, expected: 6000, collected: 0 },
          { id: expect.any(String), name: "Kids 2x", members: 2, paid: 1, expected: 9000, collected: 4500 },
        ],
        unpaidMembers: [
          { id: nora, name: "Test", surname: "Jurić", subscription: { id: expect.any(String), name: "Kids 2x" }, attendedSessions: 0 },
          { id: mia, name: "Test", surname: "Novak", subscription: { id: adults.id, name: "Adults 3x" }, attendedSessions: 0 },
        ],
      });
    });

    it("keeps the prices a month was set with", async () => {
      const [kids] = (await listSubscriptions(prisma, actor.orgId)).items;
      await updateSubscription(prisma, actor, kids?.id ?? "", { ...kids2x, price: 9900 });
      expect((await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).expected).toBe(9000);
    });

    it("counts only the month's own trainings of unpaid members", async () => {
      for (const month of ["2026-12", "2027-01"]) {
        const { sessions } = await getGroupAttendance(prisma, actor.orgId, groupId, month);
        for (const session of sessions.slice(0, 2)) {
          await markAttendance(prisma, actor, { groupId, sessionId: session.id, memberId: leo }, TODAY);
        }
      }
      const { unpaidMembers } = await getSubscriptionSummary(prisma, actor.orgId, "2026-12");
      expect(unpaidMembers.map((member) => [member.id, member.attendedSessions])).toEqual([
        [nora, 0],
        [leo, 2],
      ]);
    });

    it("is empty for a month without subscriptions", async () => {
      expect(await getSubscriptionSummary(prisma, actor.orgId, "2027-02")).toMatchObject({ members: 0, expected: 0, bySubscription: [], unpaidMembers: [] });
    });
  });

  describe("listOverduePayments", () => {
    it("lists unpaid past months with a subscription, by surname", async () => {
      await pay(nora, "2027-01");
      expect(await listOverduePayments(prisma, actor.orgId, TODAY)).toEqual({
        items: [
          {
            id: nora,
            name: "Test",
            surname: "Jurić",
            months: [{ month: "2026-12", subscription: { id: expect.any(String), name: "Kids 2x" }, days: null, amount: 4500 }],
            total: 4500,
          },
          {
            id: leo,
            name: "Test",
            surname: "Perić",
            months: [{ month: "2026-12", subscription: { id: expect.any(String), name: "Kids 2x" }, days: null, amount: 4500 }],
            total: 4500,
          },
        ],
        total: 9000,
      });
    });

    it("leaves out paid months, the current month and archived members", async () => {
      await pay(leo, "2026-12");
      await archiveMember(prisma, { orgId: actor.orgId, userId: Number(adminId) }, nora, new Date(), TODAY);
      expect(await listOverduePayments(prisma, actor.orgId, TODAY)).toEqual({ items: [], total: 0 });
    });

    it("lists the current month once it has passed", async () => {
      await pay(leo, "2026-12");
      await pay(nora, "2026-12");
      const overdue = await listOverduePayments(prisma, actor.orgId, "2027-02-01");
      expect(overdue.items.map((item) => item.months.map((entry) => entry.month))).toEqual([["2027-01"], ["2027-01"]]);
    });

    it("leaves out months before December 2026", async () => {
      const [kids] = (await listSubscriptions(prisma, actor.orgId)).items;
      await createMonthSessions(prisma, actor, groupId, "2026-11", "2026-11-01");
      await setMonthSubscription(prisma, actor, { groupId, month: "2026-11", memberId: leo }, kids?.id ?? "");
      const overdue = await listOverduePayments(prisma, actor.orgId, TODAY);
      expect(overdue.items.flatMap((item) => item.months.map((entry) => entry.month))).toEqual(["2026-12", "2026-12"]);
    });

    it("lists the same members as the unpaid filter of the members list", async () => {
      expect(await unpaidMemberIds(TODAY)).toEqual([nora, leo]);
      await pay(leo, "2026-12");
      expect(await unpaidMemberIds(TODAY)).toEqual([nora]);
    });
  });

  describe("a daily subscription", () => {
    const daily = { billing: "daily" as const, name: "Daily", sessionsPerWeek: null, price: 800 };
    let subscriptionId: string;

    beforeEach(async () => {
      await pay(leo, "2026-12");
      await pay(nora, "2026-12");
      subscriptionId = (await createSubscription(prisma, actor, daily)).id;
      await setMonthSubscription(prisma, actor, { groupId, month: "2026-12", memberId: mia }, subscriptionId);
    });

    const attend = async (memberId: string, date: string, inGroup = groupId) => {
      const { sessions } = await getGroupAttendance(prisma, actor.orgId, inGroup, "2026-12");
      const sessionId = sessions.find((session) => session.date === date)?.id ?? "";
      await markAttendance(prisma, actor, { groupId: inGroup, sessionId, memberId }, TODAY);
    };
    const miaOnSheet = async () =>
      (await getGroupAttendance(prisma, actor.orgId, groupId, "2026-12")).members.find((member) => member.id === mia);
    const dailySummary = async () =>
      (await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).bySubscription.find(
        (row) => row.id === subscriptionId,
      );

    it("costs nothing without an attended day", async () => {
      expect((await miaOnSheet())?.subscription).toMatchObject({ billing: "daily", price: 800, days: 0, amount: 0 });
      expect(await dailySummary()).toBeUndefined();
      expect((await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).unpaidMembers.map((row) => row.id)).not.toContain(mia);
      expect(await listOverduePayments(prisma, actor.orgId, TODAY)).toEqual({ items: [], total: 0 });
      expect(await unpaidMemberIds(TODAY)).toEqual([]);
    });

    it("costs the price for each attended day of that month", async () => {
      await attend(mia, "2026-12-07");
      await attend(mia, "2026-12-14");

      expect((await miaOnSheet())?.subscription).toMatchObject({ days: 2, amount: 1600 });
      expect(await dailySummary()).toMatchObject({ members: 1, paid: 0, expected: 1600, collected: 0 });
      const overdue = await listOverduePayments(prisma, actor.orgId, TODAY);
      expect(overdue.items).toMatchObject([{ id: mia, months: [{ month: "2026-12", days: 2, amount: 1600 }], total: 1600 }]);
      expect(await unpaidMemberIds(TODAY)).toEqual([mia]);
      const history = await getMemberHistory(prisma, actor.orgId, mia);
      expect(history.months.map((row) => [row.month, row.subscription?.days])).toEqual([
        ["2027-01", undefined],
        ["2026-12", 2],
      ]);
    });

    it("counts two trainings on one day, in different groups, as one day but two sessions", async () => {
      const trainerId = String((await createLoginMember(prisma, orgId, "trainer", "second@example.com")).userId);
      const second = await createGroup(prisma, actor, {
        ownerId: trainerId,
        days: ["monday"],
        from: "18:00",
        to: "19:00",
        ageFrom: null,
        ageTo: null,
        maxMembers: null,
      });
      await addGroupMember(prisma, actor, second.id, mia, "2026-12-01");
      await createMonthSessions(prisma, actor, second.id, "2026-12", "2026-12-01");
      await attend(mia, "2026-12-07");
      await attend(mia, "2026-12-07", second.id);
      await attend(mia, "2026-12-14", second.id);

      expect((await miaOnSheet())?.subscription).toMatchObject({ days: 2, amount: 1600 });
      expect((await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).unpaidMembers).toMatchObject([
        { id: mia, attendedSessions: 3 },
      ]);
    });

    it("stays paid when the member attends another day", async () => {
      await pay(mia, "2026-12");
      await attend(mia, "2026-12-07");

      expect(await miaOnSheet()).toMatchObject({ paid: true, subscription: { days: 1, amount: 800 } });
      expect(await dailySummary()).toMatchObject({ paid: 1, expected: 800, collected: 800 });
      expect(await listOverduePayments(prisma, actor.orgId, TODAY)).toEqual({ items: [], total: 0 });
    });
  });
});
