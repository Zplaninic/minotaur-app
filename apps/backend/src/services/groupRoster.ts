import type { Month } from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { monthStart } from "./dates.js";

// Checks that a request's group and member belong together, shared by the
// services that work on a group's monthly sheet.

type DbClient = Db | Prisma.TransactionClient;

export type MonthMemberTarget = { groupId: string; month: Month; memberId: string };

export const groupNotFound = (): AppError => new AppError("NOT_FOUND", 404, "Group not found");
export const memberNotFound = (): AppError => new AppError("NOT_FOUND", 404, "Member not found");

// A group of another org is as unknown as one that does not exist.
export const requireGroup = async (db: DbClient, orgId: number, groupId: number) => {
  const group = await db.group.findUnique({
    where: { id: groupId, orgId, deletedAt: null },
    select: { id: true, days: true },
  });
  if (!group) {
    throw groupNotFound();
  }
  return group;
};

// A member who is not where the request needs them: NOT_FOUND when the member
// does not exist in the org at all, otherwise a validation error with the reason.
const refuseMember = async (db: DbClient, orgId: number, memberId: number, reason: string): Promise<never> => {
  if (!(await db.member.findUnique({ where: { id: memberId, orgId, deletedAt: null }, select: { id: true } }))) {
    throw memberNotFound();
  }
  throw new AppError("VALIDATION_ERROR", 400, reason);
};

export const requireOnRoster = async (
  db: DbClient,
  orgId: number,
  groupId: number,
  month: Month,
  memberId: number,
): Promise<void> => {
  const onRoster = await db.groupMonthMember.findUnique({
    where: { groupId_month_memberId: { groupId, month: monthStart(month), memberId } },
    select: { memberId: true },
  });
  if (!onRoster) {
    await refuseMember(db, orgId, memberId, "The member is not on this month's roster");
  }
};
