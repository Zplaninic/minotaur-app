import {
  ADULT_AGE,
  type CreateGuardianBody,
  type CreateMemberBody,
  type ListMembersQuery,
  type ListMembersResponse,
  type MemberDiscountResponse,
  type MemberGuardianInput,
  type MemberResponse,
  type SetMemberDiscountBody,
  type UpdateMemberBody,
} from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { diff, hasChanges, recordEvent, type Actor } from "./audit.js";
import { monthOf, monthStart, toDbDate, toIsoDate } from "./dates.js";
import { leaveGroups } from "./groups.js";
import { guardianSelect, toGuardianResponse } from "./guardians.js";
import { requireDbId, toApiId } from "./ids.js";
import { listOverduePayments } from "./subscriptions.js";
import { syncUserFromMember } from "./users.js";

const memberSelect = {
  id: true,
  orgId: true,
  name: true,
  surname: true,
  birthday: true,
  taxNumber: true,
  email: true,
  phone: true,
  isNew: true,
  createdAt: true,
  user: { select: { id: true, role: true } },
  guardians: {
    select: { guardian: { select: guardianSelect } },
    orderBy: [{ guardian: { name: "asc" } }, { guardian: { surname: "asc" } }, { guardianId: "asc" }],
  },
} satisfies Prisma.MemberSelect;

type MemberRow = Prisma.MemberGetPayload<{ select: typeof memberSelect }>;

// Members who train in groups: everyone but the team. The same rule as
// canTrainInGroups in @repo/shared, as a database filter.
export const traineeWhere = {
  OR: [{ user: { is: null } }, { user: { is: { role: "climber" } } }],
} satisfies Prisma.MemberWhereInput;

type ResolvedGuardian =
  | { kind: "existing"; id: number; details: CreateGuardianBody | undefined }
  | ({ kind: "new" } & CreateGuardianBody);

// Age in whole years. Both dates are YYYY-MM-DD; today is the day at the gym.
// The MM-DD parts sort like the days of the year they stand for.
export const ageOn = (birthday: string, today: string): number => {
  const age = Number(today.slice(0, 4)) - Number(birthday.slice(0, 4));
  return today.slice(5) < birthday.slice(5) ? age - 1 : age;
};

const toMemberResponse = (member: MemberRow): MemberResponse => ({
  id: toApiId(member.id),
  orgId: toApiId(member.orgId),
  name: member.name,
  surname: member.surname,
  birthday: member.birthday ? toIsoDate(member.birthday) : null,
  taxNumber: member.taxNumber,
  email: member.email,
  phone: member.phone,
  guardians: member.guardians.map((link) => toGuardianResponse(link.guardian)),
  user: member.user ? { id: toApiId(member.user.id), role: member.user.role } : null,
  isNew: member.isNew,
  createdAt: member.createdAt.toISOString(),
});

// Lower case without accents, so "cosic" finds "Ćosić". đ is a letter of its
// own in Unicode, not d with an accent.
const foldText = (text: string): string =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("đ", "d");

// Every word of the search must match the name, surname or email. Matched here
// because Prisma cannot ignore accents; a club has few enough members.
const searchWhere = async (db: Db, orgId: number, search: string | undefined): Promise<Prisma.MemberWhereInput> => {
  const words = foldText(search ?? "").split(/\s+/).filter((word) => word !== "");
  if (words.length === 0) {
    return {};
  }
  const members = await db.member.findMany({
    where: { orgId, deletedAt: null },
    select: { id: true, name: true, surname: true, email: true },
  });
  const matches = members.filter((member) => {
    const fields = [member.name, member.surname ?? "", member.email ?? ""].map(foldText);
    return words.every((word) => fields.some((field) => field.includes(word)));
  });
  return { id: { in: matches.map((member) => member.id) } };
};

// With unpaid, only members who owe money for a past month, the same ones that
// listOverduePayments lists. today is YYYY-MM-DD at the gym.
const unpaidWhere = async (db: Db, orgId: number, today: string): Promise<Prisma.MemberWhereInput> => {
  const { items } = await listOverduePayments(db, orgId, today);
  return { id: { in: items.map((item) => requireDbId(item.id, "Member not found")) } };
};

export const listMembers = async (
  db: Db,
  orgId: number,
  query: ListMembersQuery,
  today: string,
): Promise<ListMembersResponse> => {
  const where: Prisma.MemberWhereInput = {
    orgId,
    deletedAt: null,
    AND: [
      await searchWhere(db, orgId, query.search),
      ...(query.unpaid ? [await unpaidWhere(db, orgId, today)] : []),
    ],
  };
  const [total, members] = await db.$transaction([
    db.member.count({ where }),
    db.member.findMany({
      where,
      select: memberSelect,
      orderBy: [{ name: "asc" }, { surname: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
  ]);
  return { items: members.map(toMemberResponse), page: query.page, pageSize: query.pageSize, total };
};

type DbClient = Db | Prisma.TransactionClient;

// A birthday cannot be in the future, and a minor needs a guardian. Without a
// birthday the age is unknown, so no guardian is required. today is
// YYYY-MM-DD at the gym; ISO dates sort like the days they stand for.
const requireValidBirthday = (
  body: { birthday?: string | undefined; guardians: readonly unknown[] },
  today: string,
): void => {
  if (body.birthday === undefined) {
    return;
  }
  if (body.birthday > today) {
    throw new AppError("VALIDATION_ERROR", 400, "The birthday cannot be in the future");
  }
  if (body.guardians.length === 0 && ageOn(body.birthday, today) < ADULT_AGE) {
    throw new AppError("VALIDATION_ERROR", 400, `A member younger than ${ADULT_AGE} needs at least one guardian`);
  }
};

const resolveGuardians = (guardians: readonly MemberGuardianInput[]): ResolvedGuardian[] =>
  guardians.map((guardian) =>
    guardian.kind === "existing"
      ? { kind: "existing", id: requireDbId(guardian.guardianId, "Guardian not found"), details: guardian.details }
      : guardian,
  );

const requireExistingGuardians = async (
  db: DbClient,
  orgId: number,
  guardians: readonly ResolvedGuardian[],
): Promise<void> => {
  const existingIds = guardians.flatMap((guardian) => (guardian.kind === "existing" ? [guardian.id] : []));
  if ((await db.guardian.count({ where: { orgId, id: { in: existingIds } } })) !== existingIds.length) {
    throw new AppError("NOT_FOUND", 404, "Guardian not found");
  }
};

const guardianData = (guardian: CreateGuardianBody) => ({
  name: guardian.name,
  surname: guardian.surname ?? null,
  email: guardian.email ?? null,
  phone: guardian.phone ?? null,
});

// Creates the new guardians, saves the edited details of existing ones, and
// links every guardian to the member.
const linkGuardians = async (
  db: DbClient,
  orgId: number,
  memberId: number,
  guardians: readonly ResolvedGuardian[],
): Promise<void> => {
  for (const guardian of guardians) {
    if (guardian.kind === "existing" && guardian.details) {
      await db.guardian.update({ where: { id: guardian.id, orgId }, data: guardianData(guardian.details) });
    }
    const guardianId =
      guardian.kind === "existing"
        ? guardian.id
        : (await db.guardian.create({ data: { orgId, ...guardianData(guardian) }, select: { id: true } })).id;
    await db.memberGuardian.create({ data: { memberId, guardianId } });
  }
};

export const createMember = async (
  db: Db,
  actor: Actor,
  body: CreateMemberBody,
  today: string,
): Promise<MemberResponse> => {
  requireValidBirthday(body, today);
  const { orgId } = actor;
  const guardians = resolveGuardians(body.guardians);

  return db.$transaction(async (tx) => {
    await requireExistingGuardians(tx, orgId, guardians);

    const member = await tx.member.create({
      data: {
        orgId,
        name: body.name,
        surname: body.surname ?? null,
        birthday: body.birthday ? toDbDate(body.birthday) : null,
        taxNumber: body.taxNumber ?? null,
        email: body.email ?? null,
        phone: body.phone ?? null,
      },
      select: { id: true },
    });
    await linkGuardians(tx, orgId, member.id, guardians);
    await recordEvent(tx, actor, { action: "member_created", memberId: member.id });

    return toMemberResponse(await tx.member.findUniqueOrThrow({ where: { id: member.id }, select: memberSelect }));
  });
};

export const getMember = async (db: Db, orgId: number, memberId: string): Promise<MemberResponse> => {
  const member = await db.member.findUnique({
    where: { id: requireDbId(memberId, "Member not found"), orgId, deletedAt: null },
    select: memberSelect,
  });
  if (!member) {
    throw new AppError("NOT_FOUND", 404, "Member not found");
  }
  return toMemberResponse(member);
};

// Replaces the editable fields. A taken OIB is a unique constraint error,
// answered as CONFLICT. Unlinked guardians are kept. A linked account takes
// the changed name, surname and email (see syncUserFromMember).
const editableSelect = {
  name: true,
  surname: true,
  birthday: true,
  taxNumber: true,
  email: true,
  phone: true,
  guardians: { select: { guardian: { select: guardianSelect } } },
} satisfies Prisma.MemberSelect;

// Every editable field is personal, so the log only marks which ones changed.
const EDITABLE_FIELDS = ["name", "surname", "birthday", "taxNumber", "email", "phone", "guardians"] as const;

const editableFieldsOf = (member: Prisma.MemberGetPayload<{ select: typeof editableSelect }>) => ({
  name: member.name,
  surname: member.surname,
  birthday: member.birthday ? toIsoDate(member.birthday) : null,
  taxNumber: member.taxNumber,
  email: member.email,
  phone: member.phone,
  // Which guardians, and their details: an edit of either counts as a change.
  guardians: member.guardians.map(({ guardian }) => JSON.stringify(Object.values(toGuardianResponse(guardian)))).toSorted(),
});

export const updateMember = async (
  db: Db,
  actor: Actor,
  memberId: string,
  body: UpdateMemberBody,
  today: string,
): Promise<MemberResponse> => {
  requireValidBirthday(body, today);
  const memberDbId = requireDbId(memberId, "Member not found");
  const guardians = resolveGuardians(body.guardians);

  return db.$transaction(async (tx) => {
    const member = await tx.member.findUnique({
      where: { id: memberDbId, orgId: actor.orgId, deletedAt: null },
      select: editableSelect,
    });
    if (!member) {
      throw new AppError("NOT_FOUND", 404, "Member not found");
    }
    await requireExistingGuardians(tx, actor.orgId, guardians);

    await tx.member.update({
      where: { id: memberDbId },
      data: {
        name: body.name,
        surname: body.surname ?? null,
        birthday: body.birthday ? toDbDate(body.birthday) : null,
        taxNumber: body.taxNumber ?? null,
        email: body.email ?? null,
        phone: body.phone ?? null,
      },
    });
    await syncUserFromMember(tx, memberDbId, {
      ...(body.name === member.name ? {} : { name: body.name }),
      ...((body.surname ?? null) === member.surname ? {} : { surname: body.surname ?? null }),
      ...((body.email ?? null) === member.email ? {} : { email: body.email ?? null }),
    });
    await tx.memberGuardian.deleteMany({ where: { memberId: memberDbId } });
    await linkGuardians(tx, actor.orgId, memberDbId, guardians);

    const after = await tx.member.findUniqueOrThrow({ where: { id: memberDbId }, select: editableSelect });
    const changes = diff(editableFieldsOf(member), editableFieldsOf(after), EDITABLE_FIELDS);
    if (hasChanges(changes)) {
      await recordEvent(tx, actor, { action: "member_updated", memberId: memberDbId, changes });
    }

    return toMemberResponse(await tx.member.findUniqueOrThrow({ where: { id: memberDbId }, select: memberSelect }));
  });
};

// Sets or removes the "New" badge. Setting it to what it already is changes nothing.
export const setMemberNew = async (db: Db, actor: Actor, memberId: string, isNew: boolean): Promise<void> => {
  const id = requireDbId(memberId, "Member not found");
  await db.$transaction(async (tx) => {
    const before = await tx.member.findUnique({
      where: { id, orgId: actor.orgId, deletedAt: null },
      select: { isNew: true },
    });
    if (!before) {
      throw new AppError("NOT_FOUND", 404, "Member not found");
    }
    if (before.isNew === isNew) {
      return;
    }
    await tx.member.update({ where: { id }, data: { isNew } });
    await recordEvent(tx, actor, {
      action: "member_new_set",
      memberId: id,
      changes: { isNew: { from: before.isNew, to: isNew } },
    });
  });
};

const discountSelect = { discountPercent: true, discountDescription: true } satisfies Prisma.MemberSelect;

const requireDiscount = async (db: DbClient, orgId: number, id: number): Promise<MemberDiscountResponse> => {
  const member = await db.member.findUnique({ where: { id, orgId, deletedAt: null }, select: discountSelect });
  if (!member) {
    throw new AppError("NOT_FOUND", 404, "Member not found");
  }
  return member;
};

export const getMemberDiscount = async (db: Db, orgId: number, memberId: string): Promise<MemberDiscountResponse> =>
  requireDiscount(db, orgId, requireDbId(memberId, "Member not found"));

// Sets the member's discount, for new months and for the current and later
// months that already exist, paid or not. Past months stay as they were. The
// description is free text about a member, so the log only marks that it
// changed. today is YYYY-MM-DD at the gym.
export const setMemberDiscount = async (
  db: Db,
  actor: Actor,
  memberId: string,
  body: SetMemberDiscountBody,
  today: string,
): Promise<void> => {
  const id = requireDbId(memberId, "Member not found");
  const after = { discountPercent: body.discountPercent, discountDescription: body.discountDescription };
  await db.$transaction(async (tx) => {
    const changes = diff({ ...(await requireDiscount(tx, actor.orgId, id)) }, after, ["discountDescription"]);
    if (!hasChanges(changes)) {
      return;
    }
    await tx.member.update({ where: { id }, data: after });
    await tx.memberMonth.updateMany({
      where: { memberId: id, month: { gte: monthStart(monthOf(today)) } },
      data: { discountPercent: body.discountPercent },
    });
    await recordEvent(tx, actor, { action: "member_discount_set", memberId: id, changes });
  });
};

// Hides the member and keeps their past rosters and attendance for history.
// They leave their groups and the rosters after the current month, the same
// as being removed from a group. A linked account is not touched: who can log
// in is managed on the team and climber pages. today is YYYY-MM-DD at the gym.
export const archiveMember = async (
  db: Db,
  actor: Actor,
  memberId: string,
  now: Date,
  today: string,
): Promise<void> => {
  const memberDbId = requireDbId(memberId, "Member not found");
  await db.$transaction(async (tx) => {
    const { count } = await tx.member.updateMany({
      where: { id: memberDbId, orgId: actor.orgId, deletedAt: null },
      data: { deletedAt: now },
    });
    if (count === 0) {
      throw new AppError("NOT_FOUND", 404, "Member not found");
    }
    await leaveGroups(tx, memberDbId, today);
    await recordEvent(tx, actor, { action: "member_archived", memberId: memberDbId });
  });
};
