import { email, MAX_NAME_LENGTH, personName } from "@repo/shared";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { AppError } from "../errors.js";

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
  const org = await db.org.create({ data: parsed.data, select: { id: true } });
  return org.id;
};
