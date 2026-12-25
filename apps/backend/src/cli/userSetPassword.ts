import { setUserPassword } from "../services/users.js";
import { readNewPassword } from "./readPassword.js";
import { requiredId, runCommand, systemActorForUser } from "./run.js";

await runCommand(
  "pnpm --filter @repo/backend user:set-password --user-id <id>",
  { "user-id": { type: "string" } },
  async (db, values) => {
    const userId = requiredId(values, "user-id");
    await setUserPassword(db, await systemActorForUser(db, userId), userId, await readNewPassword());
    return `New password set for user ${userId}; their existing sessions were ended.`;
  },
);
