import { randomInt } from "node:crypto";
import { email, MAX_NAME_LENGTH, personName } from "@repo/shared";
import { z } from "zod";
import type { JoinCodeResponse } from "@repo/shared";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";
import { recordEvent, type Actor } from "./audit.js";

// Letters and digits that cannot be mistaken for each other when typed.
const JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const JOIN_CODE_LENGTH = 8;

// The code in an org's signup link. Shared openly at the gym, so it is not a
// secret like a password; a new one makes the old link stop working.
export const newJoinCode = (): string =>
  Array.from({ length: JOIN_CODE_LENGTH }, () => JOIN_CODE_ALPHABET.charAt(randomInt(JOIN_CODE_ALPHABET.length))).join("");

// Only backend commands create orgs, so this input is not part of the API contract.
const createOrgInput = z.object({
  name: z.string().trim().min(1).max(MAX_NAME_LENGTH),
  contactName: personName,
  email,
});
export type CreateOrgInput = z.input<typeof createOrgInput>;

export const createOrg = async (db: Db, input: CreateOrgInput): Promise<number> => {
  const parsed = createOrgInput.safeParse(input);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))];
    throw new AppError("VALIDATION_ERROR", 400, `Invalid org: ${fields.join(", ")}`);
  }
  const org = await db.org.create({ data: { ...parsed.data, joinCode: newJoinCode() }, select: { id: true } });
  return org.id;
};

export const getJoinCode = async (db: Db, orgId: number): Promise<JoinCodeResponse> => {
  const org = await db.org.findUniqueOrThrow({ where: { id: orgId }, select: { joinCode: true } });
  return { joinCode: org.joinCode };
};

// The old signup link stops working; accounts made with it stay.
export const resetJoinCode = async (db: Db, actor: Actor): Promise<JoinCodeResponse> =>
  db.$transaction(async (tx) => {
    const org = await tx.org.update({ where: { id: actor.orgId }, data: { joinCode: newJoinCode() }, select: { joinCode: true } });
    await recordEvent(tx, actor, { action: "org_join_code_reset" });
    return { joinCode: org.joinCode };
  });
