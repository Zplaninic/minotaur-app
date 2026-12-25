import { email as emailSchema, userRole, type UserRole } from "@repo/shared";
import { config } from "../config.js";
import { systemActor } from "../services/audit.js";
import { isoDateIn } from "../services/dates.js";
import { createUser, createUserForMember } from "../services/users.js";
import { readNewPassword } from "./readPassword.js";
import { required, requiredId, runCommand, systemActorForMember } from "./run.js";

const roles = userRole.options.join("|");
const usage = `pnpm --filter @repo/backend user:create --member-id <id> --role <${roles}>
   or: pnpm --filter @repo/backend user:create --org-id <id> --name <name> --surname <surname> --email <email> --role <${roles}>`;

const parseRole = (value: string): UserRole => {
  const parsed = userRole.safeParse(value);
  if (!parsed.success) {
    throw new Error(`--role must be one of: ${userRole.options.join(", ")}`);
  }
  return parsed.data;
};

await runCommand(
  usage,
  {
    "member-id": { type: "string" },
    "org-id": { type: "string" },
    name: { type: "string" },
    surname: { type: "string" },
    email: { type: "string" },
    role: { type: "string" },
  },
  async (db, values) => {
    const role = parseRole(required(values, "role"));

    if (values["member-id"]) {
      const memberId = requiredId(values, "member-id");
      const userId = await createUserForMember(
        db,
        await systemActorForMember(db, memberId),
        memberId,
        role,
        await readNewPassword(),
        isoDateIn(new Date(), config.GYM_TIME_ZONE),
      );
      return `Created user ${userId} as ${role} for member ${memberId}; they log in with their member email.`;
    }

    const userId = await createUser(
      db,
      systemActor(requiredId(values, "org-id")),
      { name: required(values, "name"), surname: required(values, "surname"), email: required(values, "email") },
      role,
      await readNewPassword(),
    );
    return `Created user ${userId} as ${role}; they log in with ${emailSchema.parse(required(values, "email"))}.`;
  },
);
