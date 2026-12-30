import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClubMember, createLoginMember, createOrg, resetDb } from "../../test/db.js";
import { prisma } from "../db/client.js";
import {
  addMonthMember,
  createMonthSessions,
  getGroupAttendance,
  markAttendance,
  removeMonthMember,
} from "./attendance.js";
import { setMonthSubscription } from "./memberMonths.js";
import { setMemberMonthPaid, setMemberMonthWaived, setMonthPaid } from "./payments.js";
import { systemActor, type Actor } from "./audit.js";
import { addGroupMember, archiveGroup, createGroup, removeGroupMember } from "./groups.js";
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
        paidMembers: [
          { id: leo, name: "Test", surname: "Perić", subscription: { id: expect.any(String), name: "Kids 2x" }, paidAmount: 4500 },
        ],
        waivedMembers: [],
        unpaidMembers: [
          { id: nora, name: "Test", surname: "Jurić", subscription: { id: expect.any(String), name: "Kids 2x" }, attendedSessions: 0, owed: 4500, paidAmount: null },
          { id: mia, name: "Test", surname: "Novak", subscription: { id: adults.id, name: "Adults 3x" }, attendedSessions: 0, owed: 6000, paidAmount: null },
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
            archived: false,
            months: [{ month: "2026-12", subscription: { id: expect.any(String), name: "Kids 2x" }, days: null, amount: 4500, paidAmount: null }],
            total: 4500,
          },
          {
            id: leo,
            name: "Test",
            surname: "Perić",
            archived: false,
            months: [{ month: "2026-12", subscription: { id: expect.any(String), name: "Kids 2x" }, days: null, amount: 4500, paidAmount: null }],
            total: 4500,
          },
        ],
        total: 9000,
      });
    });

    it("leaves out paid months and the current month, and keeps archived members", async () => {
      await pay(leo, "2026-12");
      await archiveMember(prisma, { orgId: actor.orgId, userId: Number(adminId) }, nora, new Date(), TODAY);
      const overdue = await listOverduePayments(prisma, actor.orgId, TODAY);
      expect(overdue).toMatchObject({ items: [{ id: nora, archived: true, months: [{ month: "2026-12" }] }], total: 4500 });
      expect(await unpaidMemberIds(TODAY)).toEqual([]);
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

  describe("a month the member is on no roster of", () => {
    const historyMonths = async (memberId: string) =>
      (await getMemberHistory(prisma, actor.orgId, memberId)).months.map((row) => row.month);

    it("owes nothing after the member is removed from it, until they are back", async () => {
      const target = { groupId, month: "2026-12", memberId: leo };
      await removeMonthMember(prisma, actor, target);

      expect(await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).toMatchObject({ members: 1, expected: 4500 });
      expect(await unpaidMemberIds(TODAY)).toEqual([nora]);
      expect(await historyMonths(leo)).toEqual(["2027-01"]);

      await addMonthMember(prisma, actor, target, { joinGroup: false, today: TODAY });
      expect(await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).toMatchObject({ members: 2, expected: 9000 });
      expect(await unpaidMemberIds(TODAY)).toEqual([nora, leo]);
    });

    it("owes nothing after the member leaves the group or is archived", async () => {
      await createMonthSessions(prisma, actor, groupId, "2027-02", TODAY);
      await removeGroupMember(prisma, actor, groupId, leo, TODAY);
      await archiveMember(prisma, actor, nora, new Date(), TODAY);

      expect(await getSubscriptionSummary(prisma, actor.orgId, "2027-02")).toMatchObject({ members: 0, expected: 0 });
      const overdue = await listOverduePayments(prisma, actor.orgId, "2027-03-01");
      expect(overdue.items.map((item) => [item.id, item.months.map((entry) => entry.month)])).toEqual([
        [nora, ["2026-12", "2027-01"]],
        [leo, ["2026-12", "2027-01"]],
      ]);
    });

    it("owes nothing for months after the one its group was archived in", async () => {
      await createMonthSessions(prisma, actor, groupId, "2027-02", TODAY);
      await archiveGroup(prisma, actor, groupId, new Date(), TODAY);

      expect(await getSubscriptionSummary(prisma, actor.orgId, "2027-01")).toMatchObject({ members: 2 });
      expect(await getSubscriptionSummary(prisma, actor.orgId, "2027-02")).toMatchObject({ members: 0, expected: 0 });
    });

    it("still counts as collected when it was paid", async () => {
      await pay(leo, "2026-12");
      await removeMonthMember(prisma, actor, { groupId, month: "2026-12", memberId: leo });

      expect(await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).toMatchObject({ paid: 1, collected: 4500 });
      expect(await historyMonths(leo)).toEqual(["2027-01", "2026-12"]);
    });
  });

  describe("the amount paid", () => {
    it("stays when the subscription changes to a cheaper one, also when marked paid again", async () => {
      await pay(leo, "2026-12");
      const cheaper = await createSubscription(prisma, actor, { ...kids2x, name: "Kids 1x", sessionsPerWeek: 1, price: 3000 });
      await setMonthSubscription(prisma, actor, { groupId, month: "2026-12", memberId: leo }, cheaper.id);
      await pay(leo, "2026-12");

      expect(await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).toMatchObject({
        paid: 1,
        expected: 9000,
        collected: 4500,
      });
      expect(await unpaidMemberIds(TODAY)).toEqual([nora]);
    });

    it("leaves the difference owed when it changes to a dearer one", async () => {
      await pay(leo, "2026-12");
      const dearer = await createSubscription(prisma, actor, { ...kids2x, name: "Kids 3x", sessionsPerWeek: 3, price: 6000 });
      await setMonthSubscription(prisma, actor, { groupId, month: "2026-12", memberId: leo }, dearer.id);

      const { unpaidMembers, collected } = await getSubscriptionSummary(prisma, actor.orgId, "2026-12");
      expect(collected).toBe(4500);
      expect(unpaidMembers.find((member) => member.id === leo)).toMatchObject({ owed: 1500, paidAmount: 4500 });
    });

    it("is gone when the month is marked unpaid", async () => {
      await pay(leo, "2026-12");
      await setMonthPaid(prisma, actor, { groupId, month: "2026-12", memberId: leo }, false);
      expect((await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).collected).toBe(0);
    });
  });

  describe("setMemberMonthPaid", () => {
    it("settles a debt when both the group and the member are archived", async () => {
      await archiveGroup(prisma, actor, groupId, new Date(), TODAY);
      await archiveMember(prisma, actor, leo, new Date(), TODAY);
      await setMemberMonthPaid(prisma, actor, { memberId: leo, month: "2026-12" }, true);

      expect((await listOverduePayments(prisma, actor.orgId, TODAY)).items.map((item) => item.id)).toEqual([nora]);
      expect(await prisma.auditEvent.count({ where: { action: "month_paid_set", memberId: Number(leo) } })).toBe(1);
    });

    it("undoes a payment when both the group and the member are archived", async () => {
      await pay(leo, "2026-12");
      await archiveGroup(prisma, actor, groupId, new Date(), TODAY);
      await archiveMember(prisma, actor, leo, new Date(), TODAY);
      await setMemberMonthPaid(prisma, actor, { memberId: leo, month: "2026-12" }, false);

      expect(await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).toMatchObject({ collected: 0, paidMembers: [] });
      expect((await listOverduePayments(prisma, actor.orgId, TODAY)).items.map((item) => item.id)).toEqual([nora, leo]);
    });

    it("lists no payment for a month that is waived after a part was paid", async () => {
      await pay(leo, "2026-12");
      const dearer = await createSubscription(prisma, actor, { ...kids2x, name: "Kids 3x", sessionsPerWeek: 3, price: 6000 });
      await setMonthSubscription(prisma, actor, { groupId, month: "2026-12", memberId: leo }, dearer.id);
      expect((await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).paidMembers).toEqual([]);
      await setMemberMonthWaived(prisma, actor, { memberId: leo, month: "2026-12" }, { waived: true, reason: null });
      expect(await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).toMatchObject({ collected: 4500, paidMembers: [] });
    });

    it("refuses a month without a subscription, and one the member is on no roster of", async () => {
      await expect(
        setMemberMonthPaid(prisma, actor, { memberId: mia, month: "2026-12" }, true),
      ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
      await removeMonthMember(prisma, actor, { groupId, month: "2026-12", memberId: leo });
      await expect(
        setMemberMonthPaid(prisma, actor, { memberId: leo, month: "2026-12" }, true),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });
  });

  describe("setMemberMonthWaived", () => {
    const december = () => ({ memberId: leo, month: "2026-12" });
    const waive = (reason: string | null = null) =>
      setMemberMonthWaived(prisma, actor, december(), { waived: true, reason });

    it("leaves a waived month out of what is owed and collected, and lists it", async () => {
      await waive("Injury");
      expect(await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).toMatchObject({
        members: 1,
        expected: 4500,
        collected: 0,
        unpaidMembers: [{ id: nora }],
        waivedMembers: [{ id: leo, reason: "Injury", subscription: { name: "Kids 2x" } }],
      });
      expect(await unpaidMemberIds(TODAY)).toEqual([nora]);
    });

    it("carries the subscription into later months, which are owed", async () => {
      await setMemberMonthWaived(prisma, actor, { memberId: leo, month: "2027-01" }, { waived: true, reason: null });
      await createMonthSessions(prisma, actor, groupId, "2027-02", TODAY);
      const { members } = await getGroupAttendance(prisma, actor.orgId, groupId, "2027-02", {
        withDiscounts: true,
      });
      expect(members.find((member) => member.id === leo)).toMatchObject({
        subscription: { name: "Kids 2x" },
        waived: false,
      });
    });

    it("can be undone, which drops the reason, also when group and member are archived", async () => {
      await archiveGroup(prisma, actor, groupId, new Date(), TODAY);
      await archiveMember(prisma, actor, leo, new Date(), TODAY);
      await waive("Injury");
      await setMemberMonthWaived(prisma, actor, december(), { waived: false, reason: null });

      expect((await listOverduePayments(prisma, actor.orgId, TODAY)).items.map((item) => item.id)).toEqual([nora, leo]);
      const events = await prisma.auditEvent.findMany({ where: { action: "month_waived_set" }, orderBy: { id: "asc" } });
      expect(events.map((event) => event.changes)).toEqual([
        { waived: { from: false, to: true } },
        { waived: { from: true, to: false } },
      ]);
    });

    it("is never paid and waived at once, and keeps its subscription", async () => {
      await pay(nora, "2026-12");
      await expect(
        setMemberMonthWaived(prisma, actor, { memberId: nora, month: "2026-12" }, { waived: true, reason: null }),
      ).rejects.toMatchObject({ code: "CONFLICT" });

      await waive("Injury");
      await expect(
        setMonthSubscription(prisma, actor, { groupId, ...december() }, null),
      ).rejects.toMatchObject({ code: "CONFLICT" });

      await pay(leo, "2026-12");
      expect(await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).toMatchObject({
        collected: 9000,
        waivedMembers: [],
      });
    });

    it("looks paid to those who may not see payments, and unticking it changes nothing", async () => {
      await waive("Injury");
      const onSheet = async (withDiscounts: boolean) =>
        (await getGroupAttendance(prisma, actor.orgId, groupId, "2026-12", { withDiscounts })).members.find(
          (member) => member.id === leo,
        );
      expect(await onSheet(false)).toMatchObject({ paid: true, paidAmount: 4500, waived: null });
      expect(await onSheet(true)).toMatchObject({ paid: false, paidAmount: null, waived: true });
      const { months } = await getMemberHistory(prisma, actor.orgId, leo);
      expect(months.at(-1)).toMatchObject({ paid: true, waived: null, waivedReason: null });

      await setMonthPaid(prisma, actor, { groupId, ...december() }, false);
      expect(await onSheet(true)).toMatchObject({ paid: false, waived: true });
    });

    it("refuses a month without a subscription", async () => {
      await expect(
        setMemberMonthWaived(prisma, actor, { memberId: mia, month: "2026-12" }, { waived: true, reason: null }),
      ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    });

    it("shows the reason in the history only to those who may see payments", async () => {
      await waive("Injury");
      const reasons = async (withDiscounts: boolean) =>
        (await getMemberHistory(prisma, actor.orgId, leo, { withDiscounts })).months.map((row) => row.waivedReason);
      expect(await reasons(true)).toEqual([null, "Injury"]);
      expect(await reasons(false)).toEqual([null, null]);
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

    it("owes the days attended after paying, until they are paid too", async () => {
      await attend(mia, "2026-12-07");
      await pay(mia, "2026-12");
      await attend(mia, "2026-12-14");

      expect(await miaOnSheet()).toMatchObject({ paid: false, paidAmount: 800, subscription: { days: 2, amount: 1600 } });
      expect(await dailySummary()).toMatchObject({ paid: 0, expected: 1600, collected: 800 });
      expect(await listOverduePayments(prisma, actor.orgId, TODAY)).toMatchObject({
        items: [{ id: mia, months: [{ amount: 800, paidAmount: 800 }] }],
        total: 800,
      });

      await pay(mia, "2026-12");
      expect(await miaOnSheet()).toMatchObject({ paid: true, paidAmount: 1600 });
      expect(await listOverduePayments(prisma, actor.orgId, TODAY)).toEqual({ items: [], total: 0 });
    });

    it("keeps what was paid when the rest is waived", async () => {
      await attend(mia, "2026-12-07");
      await pay(mia, "2026-12");
      await attend(mia, "2026-12-14");
      await setMemberMonthWaived(prisma, actor, { memberId: mia, month: "2026-12" }, { waived: true, reason: null });

      expect(await dailySummary()).toMatchObject({ paid: 1, expected: 800, collected: 800 });
      expect(await listOverduePayments(prisma, actor.orgId, TODAY)).toEqual({ items: [], total: 0 });
    });
  });
});
