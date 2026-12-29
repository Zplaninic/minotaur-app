import { tmpdir } from "node:os";
import { join } from "node:path";
import { workerDatabase } from "./workerDatabase.js";

const testDatabaseUrl = process.env["DATABASE_URL_TEST"];
if (!testDatabaseUrl) {
  throw new Error("DATABASE_URL_TEST is not set.");
}
const worker = Number(process.env["VITEST_POOL_ID"]);
if (!Number.isInteger(worker) || worker < 1) {
  throw new Error("VITEST_POOL_ID is not set.");
}

// Runs before the test file loads src/config.ts, which reads these once.
process.env["DATABASE_URL"] = workerDatabase(testDatabaseUrl, worker).url;
// Uploaded test photos never land in the development folder.
process.env["UPLOAD_DIR"] = join(tmpdir(), "minotaur-test-uploads", String(worker));
