import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClubMember, createLoginMember, createOrg, resetDb } from "../../test/db.js";
import { prisma } from "../db/client.js";
import { createMonthSessions, getGroupAttendance } from "./attendance.js";
import { setMonthComment, setMonthSubscription } from "./memberMonths.js";
import { setMemberMonthWaived, setMonthPaid } from "./payments.js";
import { listAuditEvents, systemActor, type Actor } from "./audit.js";
import { acceptEnrollmentChild, createEnrollmentRequest } from "./enrollmentRequests.js";
import { addGroupMember, createGroup } from "./groups.js";
import { eraseMember, listArchivedMembers } from "./memberErasure.js";
import { archiveMember, createMember } from "./members.js";
import { createSubscription, getSubscriptionSummary } from "./subscriptions.js";
import { archiveUser } from "./users.js";

const TODAY = "2026-12-15";
const NOW = new Date(`${TODAY}T12:00:00.000Z`);

let orgId: string;
let actor: Actor;
let groupId: string;

beforeEach(async () => {
  await resetDb(prisma);
  orgId = await createOrg(prisma);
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
});

afterAll(async () => {
  await prisma.$disconnect();
});

const child = (name: string, guardians: Parameters<typeof createMember>[2]["guardians"]) =>
  createMember(
    prisma,
    actor,
    { name, surname: "Horvat", birthday: "2014-03-12", email: `${name}@example.com`, phone: "0910000000", guardians },
    TODAY,
  );

const archive = (id: string) => archiveMember(prisma, actor, id, NOW, TODAY);
const erase = (id: string) => eraseMember(prisma, actor, id, NOW, TODAY);

// On December's sheet with a 45 euro subscription.
const withDecember = async (memberId: string) => {
  await addGroupMember(prisma, actor, groupId, memberId, TODAY);
  const { id } = await createSubscription(prisma, actor, {
    billing: "monthly",
    name: "Kids 2x",
    sessionsPerWeek: 2,
    price: 4500,
  });
  await createMonthSessions(prisma, actor, groupId, "2026-12", TODAY);
  await setMonthSubscription(prisma, actor, { groupId, month: "2026-12", memberId }, id);
};

describe("eraseMember", () => {
  it("removes the personal data and keeps what was paid", async () => {
    const ana = await child("Ana", [{ kind: "new", name: "Iva", surname: "Horvat", email: "iva@example.com" }]);
    await withDecember(ana.id);
    await setMonthComment(prisma, actor, { groupId, month: "2026-12", memberId: ana.id }, "Knee injury");
    await setMonthPaid(prisma, actor, { groupId, month: "2026-12", memberId: ana.id }, true);
    await archive(ana.id);
    const before = await getSubscriptionSummary(prisma, actor.orgId, "2026-12");

    await erase(ana.id);

    expect(await prisma.member.findUniqueOrThrow({ where: { id: Number(ana.id) } })).toMatchObject({
      name: "",
      surname: null,
      birthday: null,
      taxNumber: null,
      email: null,
      phone: null,
      erasedAt: NOW,
    });
    expect(await prisma.guardian.count()).toBe(0);
    expect(before.collected).toBe(4500);
    expect(await getSubscriptionSummary(prisma, actor.orgId, "2026-12")).toEqual({
      ...before,
      paidMembers: before.paidMembers.map((member) => ({ ...member, name: "", surname: null })),
    });
    const { members } = await getGroupAttendance(prisma, actor.orgId, groupId, "2026-12");
    expect(members).toMatchObject([{ id: ana.id, name: "", comment: null, paid: true, paidAmount: 4500 }]);
    expect(await listArchivedMembers(prisma, actor.orgId, TODAY)).toEqual({ items: [] });
    const [event] = (await listAuditEvents(prisma, actor.orgId, { action: "member_erased", limit: 10 })).items;
    expect(event?.member).toEqual({ id: ana.id, name: "", surname: null });
  });

  it("keeps a guardian who has another child in the club", async () => {
    const ana = await child("Ana", [{ kind: "new", name: "Iva", surname: "Horvat" }]);
    const guardianId = ana.guardians[0]?.id ?? "";
    await child("Jan", [{ kind: "existing", guardianId }]);
    await archive(ana.id);
    await erase(ana.id);
    expect(await prisma.guardian.count()).toBe(1);
  });

  it("refuses an active member and one already erased", async () => {
    const { memberId } = await createClubMember(prisma, orgId);
    await expect(erase(String(memberId))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await archive(String(memberId));
    await erase(String(memberId));
    await expect(erase(String(memberId))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("refuses a member of another org", async () => {
    const { memberId } = await createClubMember(prisma, orgId);
    await archive(String(memberId));
    const other = systemActor(Number(await createOrg(prisma, "Other")));
    await expect(eraseMember(prisma, other, String(memberId), NOW, TODAY)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("refuses while the member owes, the current month included, until it is waived", async () => {
    const { memberId } = await createClubMember(prisma, orgId);
    const id = String(memberId);
    await withDecember(id);
    await archive(id);
    expect((await listArchivedMembers(prisma, actor.orgId, TODAY)).items).toMatchObject([{ id, owed: 4500 }]);
    await expect(erase(id)).rejects.toMatchObject({ code: "CONFLICT" });

    await setMemberMonthWaived(prisma, actor, { memberId: id, month: "2026-12" }, { waived: true, reason: "Injury" });
    await erase(id);
    const { waivedMembers } = await getSubscriptionSummary(prisma, actor.orgId, "2026-12");
    expect(waivedMembers).toMatchObject([{ id, name: "", reason: null }]);
  });

  it("refuses while the member can log in, then erases the archived account too", async () => {
    const { memberId, userId } = await createLoginMember(prisma, orgId, "climber");
    const id = String(memberId);
    await archive(id);
    expect((await listArchivedMembers(prisma, actor.orgId, TODAY)).items).toMatchObject([{ id, hasAccount: true }]);
    await expect(erase(id)).rejects.toMatchObject({ code: "CONFLICT" });

    await archiveUser(prisma, actor, userId, NOW);
    await erase(id);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { login: true } })).toMatchObject({
      name: "",
      surname: "",
      email: `erased-${userId}@example.invalid`,
      login: null,
    });
  });

  it("removes the child from the enrollment request, and the email once no sibling needs it", async () => {
    const request = await createEnrollmentRequest(prisma, actor, {
      parentName: "Ivan",
      parentEmail: "parent@example.com",
      rawText: "Jan and Eva",
      children: [
        { name: "Jan", age: 9 },
        { name: "Eva", age: 7 },
      ],
    });
    const accept = async (index: number) => {
      const childId = request.children[index]?.id ?? "";
      const result = await acceptEnrollmentChild(prisma, actor, request.id, childId, { groupId }, TODAY);
      return result.children.find((item) => item.id === childId)?.memberId ?? "";
    };
    const jan = await accept(0);
    const eva = await accept(1);

    await archive(jan);
    await erase(jan);
    expect(await prisma.enrollmentRequest.findMany({ include: { children: true } })).toMatchObject([
      { rawText: null, parentName: "Ivan", children: [{ name: "Eva" }] },
    ]);
    await archive(eva);
    await erase(eva);
    expect(await prisma.enrollmentRequest.count()).toBe(0);
    expect(await prisma.guardian.count()).toBe(0);
  });
});
