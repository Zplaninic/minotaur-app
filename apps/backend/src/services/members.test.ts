import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { TEST_PASSWORD, createClubMember, createGuardian, createLoginMember, createOrg, createUser as createTestUser, resetDb } from "../../test/db.js";
import { prisma } from "../db/client.js";
import { addTrainingSession, getGroupAttendance, markAttendance } from "./attendance.js";
import { systemActor, type Actor } from "./audit.js";
import { login } from "./auth.js";
import { addGroupMember, createGroup, listGroupMembers } from "./groups.js";
import { ageOn, archiveMember, createMember, getMember, listMembers, updateMember } from "./members.js";

const now = new Date("2026-11-15T12:00:00.000Z");
// The day at the gym.
const today = "2026-11-15";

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

const adult = (overrides: Partial<Parameters<typeof createMember>[2]> = {}) => ({
  name: "Marko",
  surname: "Babić",
  birthday: "1990-05-01",
  guardians: [],
  ...overrides,
});

describe("ageOn", () => {
  it("counts a birthday later this year as not yet reached", () => {
    expect(ageOn("2008-11-16", today)).toBe(17);
  });

  it("counts a birthday today as reached", () => {
    expect(ageOn("2008-11-15", today)).toBe(18);
  });
});

describe("createMember", () => {
  it("creates an adult without guardians", async () => {
    const member = await createMember(prisma, actor, adult({ email: "marko@example.com" }), today);
    expect(member).toMatchObject({
      orgId,
      name: "Marko",
      surname: "Babić",
      birthday: "1990-05-01",
      taxNumber: null,
      email: "marko@example.com",
      phone: null,
      guardians: [],
    });
  });

  it("creates a member with only a name, who can be found and later edited", async () => {
    const member = await createMember(prisma, actor, { name: "Marko", guardians: [] }, today);
    expect(member).toMatchObject({ name: "Marko", surname: null });
    const found = await listMembers(prisma, actor.orgId, { page: 1, pageSize: 20, search: "marko" }, today);
    expect(found.items.map((item) => item.id)).toEqual([member.id]);

    expect(await updateMember(prisma, actor, member.id, adult(), today)).toMatchObject({ surname: "Babić" });
    expect(await updateMember(prisma, actor, member.id, { name: "Marko", guardians: [] }, today)).toMatchObject({
      surname: null,
    });
  });

  it("keeps the surname of a member with an account", async () => {
    const { memberId } = await createLoginMember(prisma, orgId, "climber");
    await expect(
      updateMember(prisma, actor, String(memberId), { name: "Marko", guardians: [] }, today),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("creates a minor with a new and an existing guardian in one go", async () => {
    const existingId = await createGuardian(prisma, orgId, "Ivan", "Horvat");
    const member = await createMember(
      prisma,
      actor,
      adult({
        name: "Ana",
        surname: "Horvat",
        birthday: "2014-03-12",
        guardians: [
          { kind: "existing", guardianId: existingId },
          { kind: "new", name: "Iva", surname: "Horvat", phone: "+385 91 123 4567" },
        ],
      }),
      today,
    );
    expect(member.guardians.map((guardian) => guardian.name)).toEqual(["Iva", "Ivan"]);
    expect(await prisma.guardian.count()).toBe(2);
  });

  it("creates a member without a birthday and without guardians", async () => {
    const { birthday: _birthday, ...withoutBirthday } = adult();
    const member = await createMember(prisma, actor, withoutBirthday, today);
    expect(member).toMatchObject({ birthday: null, guardians: [] });
  });

  it("rejects a minor without guardians", async () => {
    await expect(createMember(prisma, actor, adult({ birthday: "2014-03-12" }), today)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("rejects an unknown guardian and creates nothing", async () => {
    const body = adult({
      guardians: [
        { kind: "new", name: "Iva", surname: "Horvat" },
        { kind: "existing", guardianId: "999999" },
      ],
    });
    await expect(createMember(prisma, actor, body, today)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await prisma.member.count()).toBe(0);
    expect(await prisma.guardian.count()).toBe(0);
  });

  it("rejects a tax number that is already used", async () => {
    await createMember(prisma, actor, adult({ taxNumber: "01234567890" }), today);
    await expect(createMember(prisma, actor, adult({ taxNumber: "01234567890" }), today)).rejects.toMatchObject({
      code: "P2002",
    });
  });
});

describe("listMembers", () => {
  it("returns members sorted by name and surname, one page at a time", async () => {
    await createMember(prisma, actor, adult({ name: "Luka", surname: "Babić" }), today);
    await createMember(prisma, actor, adult({ name: "Ana", surname: "Zorić" }), today);
    await createMember(prisma, actor, adult({ name: "Ana", surname: "Babić" }), today);

    const first = await listMembers(prisma, actor.orgId, { page: 1, pageSize: 2 }, today);
    expect(first.total).toBe(3);
    expect(first.items.map((member) => `${member.name} ${member.surname}`)).toEqual(["Ana Babić", "Ana Zorić"]);

    const second = await listMembers(prisma, actor.orgId, { page: 2, pageSize: 2 }, today);
    expect(second.items.map((member) => member.name)).toEqual(["Luka"]);
  });

  it("finds members by every search word in the name, surname or email, ignoring case", async () => {
    await createMember(prisma, actor, adult({ name: "Ana", surname: "Horvat" }), today);
    await createMember(prisma, actor, adult({ name: "Ivo", surname: "Anić" }), today);
    await createMember(prisma, actor, adult({ name: "Luka", surname: "Babić", email: "luka@primjer.hr" }), today);

    const names = async (search: string) =>
      (await listMembers(prisma, actor.orgId, { page: 1, pageSize: 20, search }, today)).items.map((member) => member.name);

    expect(await names("an")).toEqual(["Ana", "Ivo"]);
    expect(await names("ANA hor")).toEqual(["Ana"]);
    expect(await names("PRIMJER.hr")).toEqual(["Luka"]);
    expect(await names("nobody")).toEqual([]);
    expect(await names("  ")).toEqual(["Ana", "Ivo", "Luka"]);
  });

  it("ignores accents in the search and in the names", async () => {
    await createMember(prisma, actor, adult({ name: "Dora", surname: "Ćosić" }), today);
    await createMember(prisma, actor, adult({ name: "Đuro", surname: "Šimić" }), today);
    await createMember(prisma, actor, adult({ name: "Iva", surname: "Cosic" }), today);

    const names = async (search: string) =>
      (await listMembers(prisma, actor.orgId, { page: 1, pageSize: 20, search }, today)).items.map((member) => member.name);

    expect(await names("cosic")).toEqual(["Dora", "Iva"]);
    expect(await names("ĆOSIĆ")).toEqual(["Dora", "Iva"]);
    expect(await names("duro simic")).toEqual(["Đuro"]);
  });
});

describe("updateMember", () => {
  const edit: Parameters<typeof updateMember>[3] = {
    name: "Marko",
    surname: "Babić",
    birthday: "1990-05-01",
    guardians: [],
  };

  it("replaces the fields and clears the ones left out", async () => {
    const created = await createMember(
      prisma,
      actor,
      adult({ taxNumber: "12345678901", phone: "+385 91 111 2222" }),
      today,
    );
    const updated = await updateMember(
      prisma,
      actor,
      created.id,
      { ...edit, name: "Mario", email: "mario@example.com" },
      today,
    );
    expect(updated).toMatchObject({ name: "Mario", email: "mario@example.com", taxNumber: null, phone: null });
    expect(await getMember(prisma, actor.orgId, created.id)).toEqual(updated);
  });

  it("clears the birthday when it is left out", async () => {
    const created = await createMember(prisma, actor, adult(), today);
    const { birthday: _birthday, ...withoutBirthday } = edit;
    const updated = await updateMember(prisma, actor, created.id, withoutBirthday, today);
    expect(updated.birthday).toBeNull();
  });

  it("replaces the guardians and keeps the unlinked guardian", async () => {
    const first = await createGuardian(prisma, orgId, "Iva", "Horvat");
    const created = await createMember(
      prisma,
      actor,
      adult({ birthday: "2016-04-02", guardians: [{ kind: "existing", guardianId: first }] }),
      today,
    );
    const updated = await updateMember(
      prisma,
      actor,
      created.id,
      { ...edit, birthday: "2016-04-02", guardians: [{ kind: "new", name: "Goran", surname: "Babić" }] },
      today,
    );
    expect(updated.guardians.map((guardian) => guardian.name)).toEqual(["Goran"]);
    expect(await prisma.guardian.count()).toBe(2);
  });

  it("saves an existing guardian's edited details, for every member they are guardian of", async () => {
    const guardianId = await createGuardian(prisma, orgId, "Iva", "Horvat");
    const child = adult({ birthday: "2016-04-02", guardians: [{ kind: "existing", guardianId }] });
    const first = await createMember(prisma, actor, child, today);
    const sibling = await createMember(prisma, actor, { ...child, name: "Mia" }, today);
    await prisma.auditEvent.deleteMany();

    const details = { name: "Ivana", email: "ivana@example.com", phone: "091 123 4567" };
    const updated = await updateMember(
      prisma,
      actor,
      first.id,
      { ...edit, birthday: "2016-04-02", guardians: [{ kind: "existing", guardianId, details }] },
      today,
    );
    const saved = { id: guardianId, name: "Ivana", surname: null, email: "ivana@example.com", phone: "091 123 4567" };
    expect(updated.guardians).toEqual([saved]);
    expect((await getMember(prisma, actor.orgId, sibling.id)).guardians).toEqual([saved]);
    expect(await prisma.guardian.count()).toBe(1);
    // The log marks the change without the personal values.
    expect(await prisma.auditEvent.findMany({ select: { action: true, changes: true } })).toEqual([
      { action: "member_updated", changes: { guardians: { changed: true } } },
    ]);
  });

  it("leaves an existing guardian as it is without details, and logs nothing", async () => {
    const guardianId = await createGuardian(prisma, orgId, "Iva", "Horvat");
    const guardians = [{ kind: "existing" as const, guardianId }];
    const created = await createMember(prisma, actor, adult({ birthday: "2016-04-02", guardians }), today);
    await prisma.auditEvent.deleteMany();

    const updated = await updateMember(prisma, actor, created.id, { ...edit, birthday: "2016-04-02", guardians }, today);
    expect(updated.guardians).toMatchObject([{ name: "Iva", surname: "Horvat" }]);
    expect(await prisma.auditEvent.count()).toBe(0);
  });

  it("does not edit a guardian of another club", async () => {
    const otherOrg = await createOrg(prisma, "Other club");
    const guardianId = await createGuardian(prisma, otherOrg, "Iva", "Horvat");
    const created = await createMember(prisma, actor, adult(), today);
    const guardians = [{ kind: "existing" as const, guardianId, details: { name: "Changed" } }];
    await expect(updateMember(prisma, actor, created.id, { ...edit, guardians }, today)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(await prisma.guardian.findFirst({ select: { name: true } })).toEqual({ name: "Iva" });
  });

  it("keeps at least one guardian for a member under 18", async () => {
    const guardianId = await createGuardian(prisma, orgId);
    const created = await createMember(
      prisma,
      actor,
      adult({ birthday: "2016-04-02", guardians: [{ kind: "existing", guardianId }] }),
      today,
    );
    await expect(
      updateMember(prisma, actor, created.id, { ...edit, birthday: "2016-04-02" }, today),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("refuses an OIB another member has", async () => {
    await createMember(prisma, actor, adult({ taxNumber: "12345678901" }), today);
    const other = await createMember(prisma, actor, adult({ name: "Ana" }), today);
    await expect(
      updateMember(prisma, actor, other.id, { ...edit, taxNumber: "12345678901" }, today),
    ).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("gives a linked account the new name, surname and email, which they then log in with", async () => {
    const { memberId, userId } = await createLoginMember(prisma, orgId, "trainer");
    await updateMember(
      prisma,
      actor,
      String(memberId),
      { ...edit, name: "Ana", surname: "Novak", email: "New@Example.com" },
      today,
    );
    expect(
      await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, surname: true, email: true } }),
    ).toEqual({ name: "Ana", surname: "Novak", email: "new@example.com" });
    await expect(login(prisma, { email: "new@example.com", password: TEST_PASSWORD }, now)).resolves.toMatchObject({
      me: { userId: String(userId) },
    });
  });

  it("leaves a linked climber's own name and email alone when other fields are edited", async () => {
    const { userId } = await createTestUser(prisma, orgId, "climber");
    const member = await createMember(prisma, actor, adult({ email: "club@example.com" }), today);
    await prisma.user.update({ where: { id: userId }, data: { memberId: Number(member.id) } });
    const before = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, surname: true, email: true } });

    await updateMember(
      prisma,
      actor,
      member.id,
      { ...edit, email: "club@example.com", phone: "+385 91 111 2222" },
      today,
    );
    expect(
      await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, surname: true, email: true } }),
    ).toEqual(before);
  });

  it("keeps the account's email when the member's email is cleared", async () => {
    const { memberId, userId, email } = await createLoginMember(prisma, orgId, "trainer");
    await updateMember(prisma, actor, String(memberId), edit, today);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })).toEqual({ email });
  });

  it("refuses an email another account logs in with, and changes nothing", async () => {
    await createLoginMember(prisma, orgId, "admin", "taken@example.com");
    const { memberId, email } = await createLoginMember(prisma, orgId, "trainer");
    await expect(
      updateMember(prisma, actor, String(memberId), { ...edit, name: "Changed", email: "taken@example.com" }, today),
    ).rejects.toMatchObject({ code: "EMAIL_TAKEN", statusCode: 409 });
    expect(await prisma.member.findUniqueOrThrow({ where: { id: memberId }, select: { name: true, email: true } })).toEqual({
      name: "Test",
      email,
    });
  });

  it("lets an unlinked member use an email that an account logs in with", async () => {
    await createLoginMember(prisma, orgId, "admin", "taken@example.com");
    const created = await createMember(prisma, actor, adult(), today);
    await expect(
      updateMember(prisma, actor, created.id, { ...edit, email: "taken@example.com" }, today),
    ).resolves.toMatchObject({ email: "taken@example.com" });
  });

  it("refuses a birthday in the future", async () => {
    const created = await createMember(prisma, actor, adult(), today);
    const guardians = [{ kind: "new" as const, name: "Iva", surname: "Horvat" }];
    await expect(
      createMember(prisma, actor, adult({ birthday: "2026-11-16", guardians }), today),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    await expect(
      updateMember(prisma, actor, created.id, { ...edit, birthday: "2026-11-16", guardians }, today),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("answers NOT_FOUND for an unknown member or guardian", async () => {
    await expect(
      updateMember(prisma, actor, "999999", edit, today),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const created = await createMember(prisma, actor, adult(), today);
    await expect(
      updateMember(
        prisma,
        actor,
        created.id,
        { ...edit, guardians: [{ kind: "existing", guardianId: "999999" }] },
        today,
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("archiveMember", () => {
  const TODAY = "2026-11-16";

  const groupWithChild = async () => {
    const trainerId = String((await createLoginMember(prisma, orgId, "trainer")).userId);
    const groupId = (
      await createGroup(prisma, actor, {
        ownerId: trainerId,
        days: ["monday"],
        from: "18:00",
        to: "19:00",
        ageFrom: null,
        ageTo: null,
        maxMembers: null,
      })
    ).id;
    const childId = String((await createClubMember(prisma, orgId)).memberId);
    await addGroupMember(prisma, actor, groupId, childId, TODAY);
    return { trainerId, groupId, childId };
  };

  it("hides the member, takes them out of the group and keeps their attendance", async () => {
    const { groupId, childId } = await groupWithChild();
    const sessionId = (await addTrainingSession(prisma, actor, groupId, "2026-11-09", TODAY)).id;
    await addTrainingSession(prisma, actor, groupId, "2026-12-07", TODAY);
    await markAttendance(prisma, actor, { groupId, sessionId, memberId: childId }, TODAY);

    await archiveMember(prisma, actor, childId, now, TODAY);

    await expect(getMember(prisma, actor.orgId, childId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await listMembers(prisma, actor.orgId, { page: 1, pageSize: 20 }, TODAY)).items.map((member) => member.id)).not.toContain(
      childId,
    );
    expect((await listGroupMembers(prisma, actor.orgId, groupId)).items).toEqual([]);
    expect((await getGroupAttendance(prisma, actor.orgId, groupId, "2026-11")).members).toMatchObject([
      { id: childId, attendedSessionIds: [sessionId] },
    ]);
    expect((await getGroupAttendance(prisma, actor.orgId, groupId, "2026-12")).members).toEqual([]);
  });

  it("leaves a linked account alone", async () => {
    const { memberId, userId } = await createLoginMember(prisma, orgId, "climber");

    await archiveMember(prisma, actor, String(memberId), now, TODAY);

    expect(await prisma.user.findUniqueOrThrow({ where: { id: userId } })).toMatchObject({ memberId, deletedAt: null });
    expect(await prisma.login.count({ where: { userId } })).toBe(1);
  });

  it("frees the tax number of an archived member", async () => {
    const first = await createMember(prisma, actor, adult({ taxNumber: "01234567890" }), today);
    await archiveMember(prisma, actor, first.id, now, TODAY);
    const second = await createMember(prisma, actor, adult({ taxNumber: "01234567890" }), today);
    expect(second.taxNumber).toBe("01234567890");
  });

  it("answers NOT_FOUND for an unknown or already archived member", async () => {
    const { childId } = await groupWithChild();
    await archiveMember(prisma, actor, childId, now, TODAY);
    await expect(archiveMember(prisma, actor, childId, now, TODAY)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(archiveMember(prisma, actor, "abc", now, TODAY)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
