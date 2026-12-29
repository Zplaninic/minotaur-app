import type { DiscountBody, DiscountResponse, ListDiscountsResponse } from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import type { Prisma } from "../generated/prisma/client.js";
import { diff, hasChanges, initial, recordEvent, type Actor } from "./audit.js";
import { monthOf, monthStart } from "./dates.js";
import { requireDbId, toApiId } from "./ids.js";

type DbClient = Db | Prisma.TransactionClient;

const discountSelect = {
  id: true,
  name: true,
  percent: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.DiscountSelect;

type DiscountRow = Prisma.DiscountGetPayload<{ select: typeof discountSelect }>;

const toDiscountResponse = (discount: DiscountRow): DiscountResponse => ({
  id: toApiId(discount.id),
  name: discount.name,
  percent: discount.percent,
  createdAt: discount.createdAt.toISOString(),
  updatedAt: discount.updatedAt.toISOString(),
});

export const listDiscounts = async (db: Db, orgId: number): Promise<ListDiscountsResponse> => {
  const discounts = await db.discount.findMany({ where: { orgId }, select: discountSelect, orderBy: { name: "asc" } });
  return { items: discounts.map(toDiscountResponse) };
};

// A discount of another org is as unknown as one that does not exist.
export const requireDiscount = async (db: DbClient, orgId: number, discountId: string): Promise<DiscountRow> => {
  const discount = await db.discount.findUnique({
    where: { id: requireDbId(discountId, "Discount not found"), orgId },
    select: discountSelect,
  });
  if (!discount) {
    throw new AppError("NOT_FOUND", 404, "Discount not found");
  }
  return discount;
};

// Copies a percent to the members' current month, paid or not, and to later
// months that already exist. Past months stay as they were. today is
// YYYY-MM-DD at the gym.
export const applyDiscount = async (
  db: DbClient,
  member: Prisma.MemberWhereInput,
  percent: number,
  today: string,
): Promise<void> => {
  await db.memberMonth.updateMany({
    where: { member, month: { gte: monthStart(monthOf(today)) } },
    data: { discountPercent: percent },
  });
};

const auditFieldsOf = ({ name, percent }: DiscountBody) => ({ name, percent });

// A name that is already taken in the org fails with a unique constraint
// error, which the error handler answers with CONFLICT.
export const createDiscount = async (db: Db, actor: Actor, body: DiscountBody): Promise<DiscountResponse> =>
  db.$transaction(async (tx) => {
    const discount = await tx.discount.create({ data: { ...body, orgId: actor.orgId }, select: discountSelect });
    await recordEvent(tx, actor, {
      action: "discount_created",
      discountId: discount.id,
      changes: initial(auditFieldsOf(body)),
    });
    return toDiscountResponse(discount);
  });

// Replaces every field. A new percent also applies to everyone who has the
// discount, from the current month on. A taken name fails with CONFLICT.
export const updateDiscount = async (
  db: Db,
  actor: Actor,
  discountId: string,
  body: DiscountBody,
  today: string,
): Promise<DiscountResponse> =>
  db.$transaction(async (tx) => {
    const before = await requireDiscount(tx, actor.orgId, discountId);
    const discount = await tx.discount.update({ where: { id: before.id }, data: body, select: discountSelect });
    if (before.percent !== body.percent) {
      await applyDiscount(tx, { discountId: before.id }, body.percent, today);
    }
    const changes = diff(auditFieldsOf(before), auditFieldsOf(body));
    if (hasChanges(changes)) {
      await recordEvent(tx, actor, { action: "discount_updated", discountId: before.id, changes });
    }
    return toDiscountResponse(discount);
  });
