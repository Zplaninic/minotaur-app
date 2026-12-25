import { migrateUsers } from "./migrateUsers.js";
import { runCommand } from "./run.js";

const usage = "pnpm --filter @repo/backend users:migrate";

await runCommand(usage, {}, async (db) => {
  const report = await migrateUsers(db, new Date());
  const lines = Object.entries(report.counts).map(([name, count]) => `  ${name}: ${count.before} -> ${count.after}`);
  return `Created ${report.created} users.\n${lines.join("\n")}`;
});
