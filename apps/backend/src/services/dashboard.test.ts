import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClubMember, createLoginMember, createOrg, resetDb } from "../../test/db.js";
import { prisma } from "../db/client.js";
import { createMonthSessions, deleteTrainingSession, getGroupAttendance, markAttendance } from "./attendance.js";
import { setMonthSubscription } from "./memberMonths.js";
import { systemActor, type Actor } from "./audit.js";
import { getDashboard } from "./dashboard.js";
import { addGroupMember, archiveGroup, createGroup } from "./groups.js";
import { archiveMember } from "./members.js";
import { createSubscription } from "./subscriptions.js";

// A Monday. November's Monday and Wednesday sessions up to today: 2, 4, 9, 11, 16.
const TODAY = "2026-11-16";

let adminId: string;
let trainerId: string;
let orgId: string;
let actor: Actor;

beforeEach(async () => {
  await resetDb(prisma);
  orgId = await createOrg(prisma);
  actor = systemActor(Number(orgId));
  adminId = String((await createLoginMember(prisma, orgId, "admin")).userId);
  trainerId = String((await createLoginMember(prisma, orgId, "trainer")).userId);
});

afterAll(async () => {
  await prisma.$disconnect();
});

const child = async (surname: string): Promise<string> => {
  const id = String((await createClubMember(prisma, orgId, `${surname}@example.com`)).memberId);
  await prisma.member.update({ where: { id: Number(id) }, data: { surname } });
  return id;
};

const groupWith = async (days: ("monday" | "wednesday")[], memberIds: string[]): Promise<string> => {
  const { id } = await createGroup(prisma, actor, {
    ownerId: trainerId,
    days,
    from: "17:00",
    to: "18:00",
    ageFrom: null,
    ageTo: null,
    maxMembers: null,
  });
  for (const memberId of memberIds) {
    await addGroupMember(prisma, actor, id, memberId, TODAY);
  }
  await createMonthSessions(prisma, actor, id, "2026-11", TODAY);
  return id;
};

const sessionIds = async (groupId: string): Promise<string[]> =>
  (await getGroupAttendance(prisma, actor.orgId, groupId, "2026-11")).sessions.map((session) => session.id);

describe("getDashboard", () => {
  it("is empty for a gym with no groups", async () => {
    expect(await getDashboard(prisma, actor.orgId, TODAY)).toEqual({
      today: TODAY,
      month: "2026-11",
      todayGroupIds: [],
      activeMembers: 0,
      withoutSubscription: [],
      attendance: { expected: 0, attended: 0 },
    });
  });

  it("counts members, lists those without a subscription, and sums attendance up to today", async () => {
    const leo = await child("Perić");
    const nora = await child("Jurić");
    const mia = await child("Novak");
    const climbing = await groupWith(["monday", "wednesday"], [leo, nora, mia]);
    const bouldering = await groupWith(["wednesday"], [nora]);

    const kids = await createSubscription(prisma, actor, { billing: "monthly", name: "Kids 2x", sessionsPerWeek: 2, price: 4500 });
    await setMonthSubscription(prisma, actor, { groupId: climbing, month: "2026-11", memberId: leo }, kids.id);

    const [first, second, , , sixteenth, eighteenth] = await sessionIds(climbing);
    for (const [sessionId, memberId] of [
      [first, leo],
      [second, leo],
      [sixteenth, nora],
      [first, mia],
      // After today, so not counted.
      [eighteenth, nora],
    ] as const) {
      await markAttendance(
        prisma,
        actor,
        { groupId: climbing, sessionId: sessionId ?? "", memberId },
        "2026-11-30",
      );
    }
    await archiveMember(prisma, { orgId: actor.orgId, userId: Number(adminId) }, mia, new Date(), TODAY);

    expect(await getDashboard(prisma, actor.orgId, TODAY)).toEqual({
      today: TODAY,
      month: "2026-11",
      todayGroupIds: [climbing],
      activeMembers: 2,
      withoutSubscription: [{ id: nora, name: "Test", surname: "Jurić", groupIds: [climbing, bouldering] }],
      // Climbing: 5 sessions x 2 active members. Bouldering: 2 sessions (4, 11) x 1.
      attendance: { expected: 12, attended: 3 },
    });
  });

  it("leaves a group out of today when today's session was removed", async () => {
    const climbing = await groupWith(["monday"], []);
    expect((await getDashboard(prisma, actor.orgId, TODAY)).todayGroupIds).toEqual([climbing]);

    const [, , today] = await sessionIds(climbing);
    await deleteTrainingSession(prisma, actor, climbing, today ?? "");
    expect((await getDashboard(prisma, actor.orgId, TODAY)).todayGroupIds).toEqual([]);
  });

  it("leaves out archived groups", async () => {
    const leo = await child("Perić");
    const climbing = await groupWith(["monday"], [leo]);
    await archiveGroup(prisma, actor, climbing, new Date(), TODAY);

    expect(await getDashboard(prisma, actor.orgId, TODAY)).toMatchObject({
      todayGroupIds: [],
      activeMembers: 1,
      withoutSubscription: [],
      attendance: { expected: 0, attended: 0 },
    });
  });
});
