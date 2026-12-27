import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { TEST_PASSWORD, authHeaders, createClubMember, createLoginMember, createOrg, createUser as createTestUser, resetDb } from "../../test/db.js";
import { prisma } from "../db/client.js";
import { systemActor, type Actor } from "./audit.js";
import { login } from "./auth.js";
import { addGroupMember, createGroup, listGroupMembers } from "./groups.js";
import { archiveUser, createUser, createUserForMember, linkUserMember, setUserPassword, setUserRole } from "./users.js";

const now = new Date();
const NEW_PASSWORD = "a brand new password";
const TODAY = "2026-11-16";

let orgId: string;
let actor: Actor;

beforeEach(async () => {
  await resetDb(prisma);
  orgId = await createOrg(prisma);
  actor = systemActor(Number(orgId));
});

afterAll(async () => {
  await prisma.$disconnect();
});

const createMember = (email: string | null, surname: string | null = "Horvat") =>
  prisma.member.create({
    data: { orgId: Number(orgId), name: "Iva", surname, birthday: new Date("1985-04-02"), email },
    select: { id: true },
  });

const trainerGroup = async () => {
  const owner = await createLoginMember(prisma, orgId, "trainer", "owner@example.com");
  return createGroup(prisma, actor, {
    ownerId: String(owner.userId),
    days: ["monday"],
    from: "18:00",
    to: "19:00",
    ageFrom: null,
    ageTo: null,
    maxMembers: null,
  });
};

describe("createUserForMember", () => {
  it("makes an existing member a trainer who logs in with their member email", async () => {
    const { id } = await createMember("iva@example.com");
    const userId = await createUserForMember(prisma, actor, id, "trainer", NEW_PASSWORD, TODAY);

    const result = await login(prisma, { email: "iva@example.com", password: NEW_PASSWORD }, now);
    expect(result.me).toMatchObject({ userId: String(userId), name: "Iva", role: "trainer" });
    expect(await prisma.user.findUniqueOrThrow({ where: { id: userId } })).toMatchObject({ memberId: id });
  });

  it("takes a member who joins the team out of their groups", async () => {
    const group = await trainerGroup();
    const { memberId } = await createClubMember(prisma, orgId);
    await addGroupMember(prisma, actor, group.id, String(memberId), TODAY);

    await createUserForMember(prisma, actor, memberId, "trainer", NEW_PASSWORD, TODAY);
    expect((await listGroupMembers(prisma, actor.orgId, group.id)).items).toEqual([]);
  });

  it("refuses a member without an email", async () => {
    const { id } = await createMember(null);
    await expect(createUserForMember(prisma, actor, id, "trainer", NEW_PASSWORD, TODAY)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("refuses a member without a surname", async () => {
    const { id } = await createMember("iva@example.com", null);
    await expect(createUserForMember(prisma, actor, id, "trainer", NEW_PASSWORD, TODAY)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("refuses a member who already has an account", async () => {
    const { memberId } = await createLoginMember(prisma, orgId, "climber");
    await expect(createUserForMember(prisma, actor, memberId, "trainer", NEW_PASSWORD, TODAY)).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("refuses a password shorter than 12 characters", async () => {
    const { id } = await createMember("iva@example.com");
    await expect(createUserForMember(prisma, actor, id, "trainer", "short", TODAY)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("refuses an email another active account uses", async () => {
    await createTestUser(prisma, orgId, "climber", "same@example.com");
    const { id } = await createMember("same@example.com");
    await expect(createUserForMember(prisma, actor, id, "trainer", NEW_PASSWORD, TODAY)).rejects.toMatchObject({
      code: "P2002",
    });
  });
});

describe("createUser", () => {
  it("creates the first admin, with the email stored lowercase and no member", async () => {
    const userId = await createUser(
      prisma,
      actor,
      { name: "Zvonimir", surname: "Admin", email: "Admin@Example.com" },
      "admin",
      NEW_PASSWORD,
    );
    expect(await prisma.user.findUniqueOrThrow({ where: { id: userId } })).toMatchObject({
      email: "admin@example.com",
      role: "admin",
      memberId: null,
    });
    expect(await prisma.member.count()).toBe(0);
  });

  it("lets a new account use the email of an archived one", async () => {
    const { userId } = await createTestUser(prisma, orgId, "climber", "ana@example.com");
    await archiveUser(prisma, actor, userId, now);
    await expect(
      createUser(prisma, actor, { name: "Ana", surname: "Kos", email: "ana@example.com" }, "climber", NEW_PASSWORD),
    ).resolves.toEqual(expect.any(Number));
  });
});

describe("setUserPassword", () => {
  it("replaces the password and ends existing sessions", async () => {
    const { userId, email } = await createLoginMember(prisma, orgId, "admin");
    await authHeaders(prisma, userId);
    await setUserPassword(prisma, actor, userId, NEW_PASSWORD);

    expect(await prisma.session.count()).toBe(0);
    await expect(login(prisma, { email, password: TEST_PASSWORD }, now)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(login(prisma, { email, password: NEW_PASSWORD }, now)).resolves.toBeDefined();
  });
});

describe("setUserRole", () => {
  it("takes a linked member who joins the team out of their groups", async () => {
    const group = await trainerGroup();
    const { memberId, userId } = await createLoginMember(prisma, orgId, "climber");
    await addGroupMember(prisma, actor, group.id, String(memberId), TODAY);

    await setUserRole(prisma, actor, userId, "trainer", TODAY);
    expect((await listGroupMembers(prisma, actor.orgId, group.id)).items).toEqual([]);
    expect(await prisma.auditEvent.findFirst({ where: { action: "user_role_changed" } })).toMatchObject({
      userId,
      changes: { role: { from: "climber", to: "trainer" } },
    });
  });

  it("keeps the sessions: every role logs in", async () => {
    const { userId } = await createLoginMember(prisma, orgId, "trainer");
    await authHeaders(prisma, userId);
    await setUserRole(prisma, actor, userId, "climber", TODAY);
    expect(await prisma.session.count()).toBe(1);
  });

  it("answers NOT_FOUND for an archived user", async () => {
    const { userId } = await createTestUser(prisma, orgId, "climber");
    await archiveUser(prisma, actor, userId, now);
    await expect(setUserRole(prisma, actor, userId, "trainer", TODAY)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("archiveUser", () => {
  it("ends the sessions and keeps the user for history", async () => {
    const { userId } = await createTestUser(prisma, orgId, "climber");
    await authHeaders(prisma, userId);
    await archiveUser(prisma, actor, userId, now);
    expect(await prisma.session.count()).toBe(0);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: userId } })).toMatchObject({ deletedAt: now });
  });

  it("unlinks the member, so they can get a new account, and logs the unlink", async () => {
    const { memberId, userId } = await createLoginMember(prisma, orgId, "climber");
    await archiveUser(prisma, actor, userId, now);

    expect(await prisma.user.findUniqueOrThrow({ where: { id: userId } })).toMatchObject({ memberId: null });
    const event = await prisma.auditEvent.findFirstOrThrow({ where: { action: "user_archived", userId } });
    expect(event).toMatchObject({ memberId, changes: { member: { from: memberId, to: null } } });
    await expect(createUserForMember(prisma, actor, memberId, "trainer", NEW_PASSWORD, TODAY)).resolves.toBeTypeOf("number");
  });

  it("refuses the owner of an active group", async () => {
    const group = await trainerGroup();
    const owner = await prisma.group.findUniqueOrThrow({ where: { id: Number(group.id) }, select: { ownerId: true } });
    await expect(archiveUser(prisma, actor, owner.ownerId, now)).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("linkUserMember", () => {
  it("links and unlinks a member, and logs both", async () => {
    const { userId } = await createTestUser(prisma, orgId, "climber");
    const { memberId } = await createClubMember(prisma, orgId);

    await linkUserMember(prisma, actor, userId, memberId);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: userId } })).toMatchObject({ memberId });

    await linkUserMember(prisma, actor, userId, null);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: userId } })).toMatchObject({ memberId: null });
    expect(
      (await prisma.auditEvent.findMany({ where: { userId }, orderBy: { id: "asc" } })).map((event) => [event.action, event.memberId]),
    ).toEqual([
      ["user_member_linked", memberId],
      ["user_member_unlinked", memberId],
    ]);
  });

  it("refuses a member who already has an account", async () => {
    const { userId } = await createTestUser(prisma, orgId, "climber");
    const { memberId } = await createLoginMember(prisma, orgId, "trainer");
    await expect(linkUserMember(prisma, actor, userId, memberId)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("refuses a member without a surname", async () => {
    const { userId } = await createTestUser(prisma, orgId, "climber");
    const { id } = await createMember(null, null);
    await expect(linkUserMember(prisma, actor, userId, id)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("answers NOT_FOUND for a member of another club", async () => {
    const { userId } = await createTestUser(prisma, orgId, "climber");
    const { memberId } = await createClubMember(prisma, await createOrg(prisma, "Other club"));
    await expect(linkUserMember(prisma, actor, userId, memberId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
