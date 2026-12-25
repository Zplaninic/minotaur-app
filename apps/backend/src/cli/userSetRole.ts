import { userRole } from "@repo/shared";
import { config } from "../config.js";
import { isoDateIn } from "../services/dates.js";
import { setUserRole } from "../services/users.js";
import { required, requiredId, runCommand, systemActorForUser } from "./run.js";

await runCommand(
  `pnpm --filter @repo/backend user:set-role --user-id <id> --role <${userRole.options.join("|")}>`,
  { "user-id": { type: "string" }, role: { type: "string" } },
  async (db, values) => {
    const userId = requiredId(values, "user-id");
    const parsed = userRole.safeParse(required(values, "role"));
    if (!parsed.success) {
      throw new Error(`--role must be one of: ${userRole.options.join(", ")}`);
    }
    const actor = await systemActorForUser(db, userId);
    await setUserRole(db, actor, userId, parsed.data, isoDateIn(new Date(), config.GYM_TIME_ZONE));
    return `User ${userId} is now ${parsed.data}.`;
  },
);
