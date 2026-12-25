import { createOrg } from "../services/orgs.js";
import { required, runCommand } from "./run.js";

const usage = "pnpm --filter @repo/backend org:create --name <name> --contact-name <name> --email <email>";

await runCommand(
  usage,
  {
    name: { type: "string" },
    "contact-name": { type: "string" },
    email: { type: "string" },
  },
  async (db, values) => {
    const orgId = await createOrg(db, {
      name: required(values, "name"),
      contactName: required(values, "contact-name"),
      email: required(values, "email"),
    });
    return `Created org ${orgId}. Add its first admin with:
pnpm --filter @repo/backend login:create --org-id ${orgId} --name <name> --surname <surname> --email <email> --role admin`;
  },
);
