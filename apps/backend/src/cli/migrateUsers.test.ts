import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createLoginMember, createOrg, resetDb } from "../../test/db.js";
import { createSession } from "../auth/sessions.js";
import { prisma } from "../db/client.js";
import { migrateUsers } from "./migrateUsers.js";

beforeEach(async () => {
  await resetDb(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

const NOW = new Date("2026-12-25T12:00:00.000Z");

const createMember = async (orgId: string, data: { role?: "child" | "member" | "trainer"; email?: string; deletedAt?: Date } = {}) =>
  (await prisma.member.create({ data: { orgId: Number(orgId), name: "Kid", surname: "Climber", ...data }, select: { id: true } })).id;

const seed = async () => {
  const orgId = await createOrg(prisma);
  const admin = await createLoginMember(prisma, orgId, "admin");
  const trainer = await createLoginMember(prisma, orgId, "trainer");
  // A former trainer: no login any more, but owns a route log and an audit event.
  const former = await createMember(orgId, { role: "member", email: "former@example.com" });
  const child = await createMember(orgId);
  await createSession(prisma, trainer.memberId, NOW);
  const group = await prisma.group.create({
    data: { orgId: Number(orgId), ownerId: trainer.memberId, days: ["monday"], from: new Date("1970-01-01T17:00:00Z"), to: new Date("1970-01-01T18:00:00Z") },
  });
  await prisma.groupMember.create({ data: { groupId: group.id, memberId: child } });
  const route = await prisma.route.create({
    data: { orgId: Number(orgId), grade: "g6a", setterId: trainer.memberId, setOn: new Date("2026-12-01") },
  });
  await prisma.routeLog.create({ data: { routeId: route.id, memberId: former, status: "sent", climbedOn: new Date("2026-12-02") } });
  await prisma.auditEvent.create({ data: { orgId: Number(orgId), action: "member_created", actorId: former, memberId: child } });
  return { orgId, admin, trainer, former, child, group, route };
};

describe("migrateUsers", () => {
  it("makes users for staff and history, and moves every reference to them", async () => {
    const { admin, trainer, former, child, group, route } = await seed();

    const report = await migrateUsers(prisma, NOW);

    expect(report.created).toBe(3);
    const users = await prisma.user.findMany({ orderBy: { id: "asc" } });
    expect(users).toMatchObject([
      { memberId: admin.memberId, email: admin.email, role: "admin", deletedAt: null },
      { memberId: trainer.memberId, email: trainer.email, role: "trainer", deletedAt: null },
      { memberId: former, email: "former@example.com", role: "climber", deletedAt: NOW },
    ]);
    expect(users.some((user) => user.memberId === child)).toBe(false);
    const userOf = (memberId: number) => users.find((user) => user.memberId === memberId)?.id;

    expect(await prisma.login.findMany({ select: { userId: true } })).toEqual(
      expect.arrayContaining([{ userId: userOf(admin.memberId) }, { userId: userOf(trainer.memberId) }]),
    );
    expect(await prisma.session.findMany({ select: { userId: true } })).toEqual([{ userId: userOf(trainer.memberId) }]);
    expect(await prisma.group.findUnique({ where: { id: group.id } })).toMatchObject({ ownerUserId: userOf(trainer.memberId) });
    expect(await prisma.route.findUnique({ where: { id: route.id } })).toMatchObject({ setterUserId: userOf(trainer.memberId) });
    expect(await prisma.routeLog.findFirst()).toMatchObject({ userId: userOf(former) });
    expect(await prisma.auditEvent.findFirst()).toMatchObject({ actorUserId: userOf(former) });
    expect(Object.values(report.counts).every((count) => count.before === count.after)).toBe(true);
  });

  it("gives every org a join code", async () => {
    await seed();
    await migrateUsers(prisma, NOW);
    const orgs = await prisma.org.findMany();
    expect(orgs.every((org) => /^[A-Z2-9]{8}$/.test(org.joinCode ?? ""))).toBe(true);
  });

  it("can run again without making more users", async () => {
    await seed();
    await migrateUsers(prisma, NOW);
    const second = await migrateUsers(prisma, NOW);
    expect(second.created).toBe(0);
    expect(await prisma.user.count()).toBe(3);
  });

  it("changes nothing when a member who needs a user has no email", async () => {
    const orgId = await createOrg(prisma);
    await createMember(orgId, { role: "trainer" });

    await expect(migrateUsers(prisma, NOW)).rejects.toThrow("Members without an email");
    expect(await prisma.user.count()).toBe(0);
  });

  it("changes nothing when two active accounts would share an email", async () => {
    const orgId = await createOrg(prisma);
    await createLoginMember(prisma, orgId, "trainer", "same@example.com");
    // The database only keeps emails unique among trainers and admins.
    await createLoginMember(prisma, orgId, "member", "same@example.com");

    await expect(migrateUsers(prisma, NOW)).rejects.toThrow("same@example.com");
    expect(await prisma.user.count()).toBe(0);
  });
});
