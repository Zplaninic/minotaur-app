import type { ListArchivedMembersResponse } from "@repo/shared";
import { deleteUserSessions } from "../auth/sessions.js";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { recordEvent, type Actor } from "./audit.js";
import { monthOf, nextMonth } from "./dates.js";
import { requireDbId, toApiId } from "./ids.js";
import { listOverduePayments } from "./subscriptions.js";

type Tx = Prisma.TransactionClient;

// Archived members keep all their data until an admin erases it, one member at
// a time. Nothing here runs on its own.

// What each member still owes, the current month included, by API id. Archived
// members have no later months. today is YYYY-MM-DD at the gym.
const owedByMember = async (db: Db | Tx, orgId: number, today: string): Promise<ReadonlyMap<string, number>> => {
  const { items } = await listOverduePayments(db, orgId, `${nextMonth(monthOf(today))}-01`);
  return new Map(items.map((item) => [item.id, item.total]));
};

// The archived members whose data was not erased yet, by name.
export const listArchivedMembers = async (
  db: Db,
  orgId: number,
  today: string,
): Promise<ListArchivedMembersResponse> => {
  const [members, owed] = await Promise.all([
    db.member.findMany({
      where: { orgId, deletedAt: { not: null }, erasedAt: null },
      select: { id: true, name: true, surname: true, deletedAt: true, user: { select: { id: true } } },
      orderBy: [{ name: "asc" }, { surname: "asc" }, { id: "asc" }],
    }),
    owedByMember(db, orgId, today),
  ]);
  return {
    items: members.flatMap(({ id, name, surname, deletedAt, user }) =>
      deletedAt === null
        ? []
        : [
            {
              id: toApiId(id),
              name,
              surname,
              archivedAt: deletedAt.toISOString(),
              owed: owed.get(toApiId(id)) ?? 0,
              hasAccount: user !== null,
            },
          ],
    ),
  };
};

// Guardians of nobody else go with the member.
const eraseGuardians = async (tx: Tx, memberId: number): Promise<void> => {
  const links = await tx.memberGuardian.findMany({ where: { memberId }, select: { guardianId: true } });
  await tx.memberGuardian.deleteMany({ where: { memberId } });
  await tx.guardian.deleteMany({
    where: { id: { in: links.map((link) => link.guardianId) }, members: { none: {} } },
  });
};

// The request the member came from. One with siblings stays for them, without
// the email, which names every child.
const eraseEnrollment = async (tx: Tx, memberId: number): Promise<void> => {
  const children = await tx.enrollmentChild.findMany({ where: { memberId }, select: { requestId: true } });
  const id = { in: children.map((child) => child.requestId) };
  await tx.enrollmentChild.deleteMany({ where: { memberId } });
  await tx.enrollmentRequest.deleteMany({ where: { id, children: { none: {} } } });
  await tx.enrollmentRequest.updateMany({ where: { id }, data: { rawText: null } });
};

// Accounts the member had. Archiving an account unlinks it, so the log is what
// still knows whose it was. Their climbs stay, without a name.
const eraseArchivedAccounts = async (tx: Tx, memberId: number): Promise<void> => {
  const events = await tx.auditEvent.findMany({
    where: { memberId, action: "user_archived", user: { deletedAt: { not: null } } },
    select: { userId: true },
  });
  for (const userId of new Set(events.flatMap((event) => event.userId ?? []))) {
    await tx.user.update({
      where: { id: userId },
      data: { name: "", surname: "", email: `erased-${userId}@example.invalid` },
    });
    await tx.login.deleteMany({ where: { userId } });
    await tx.routeComment.deleteMany({ where: { userId } });
    await deleteUserSessions(tx, userId);
  }
};

// Removes what tells who an archived member was, for good. Attendance and
// payments stay under an empty name, so past totals do not change. Refused
// while the member owes money or can log in. today is YYYY-MM-DD at the gym.
export const eraseMember = async (
  db: Db,
  actor: Actor,
  memberId: string,
  now: Date,
  today: string,
): Promise<void> => {
  const id = requireDbId(memberId, "Member not found");
  await db.$transaction(async (tx) => {
    const member = await tx.member.findUnique({
      where: { id, orgId: actor.orgId, deletedAt: { not: null }, erasedAt: null },
      select: { user: { select: { id: true } } },
    });
    if (!member) {
      throw new AppError("NOT_FOUND", 404, "Archived member not found");
    }
    if (member.user) {
      throw new AppError("CONFLICT", 409, "The member has an account; archive it first");
    }
    if ((await owedByMember(tx, actor.orgId, today)).has(toApiId(id))) {
      throw new AppError("CONFLICT", 409, "The member owes money; mark it paid or waive it first");
    }
    await tx.member.update({
      where: { id },
      data: {
        name: "",
        surname: null,
        birthday: null,
        taxNumber: null,
        email: null,
        phone: null,
        discountId: null,
        isNew: false,
        erasedAt: now,
      },
    });
    await tx.memberMonth.updateMany({ where: { memberId: id }, data: { comment: null, waivedReason: null } });
    await eraseGuardians(tx, id);
    await eraseEnrollment(tx, id);
    await eraseArchivedAccounts(tx, id);
    await recordEvent(tx, actor, { action: "member_erased", memberId: id });
  });
};
