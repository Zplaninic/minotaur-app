import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "vitest/config";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const testDatabaseUrl = process.env["DATABASE_URL_TEST"];
if (!testDatabaseUrl) {
  throw new Error("DATABASE_URL_TEST is not set. Copy .env.example to .env.");
}
if (testDatabaseUrl === process.env["DATABASE_URL"]) {
  throw new Error("DATABASE_URL_TEST must not point at the development database.");
}

export default defineConfig({
  test: {
    env: {
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      DATABASE_URL: testDatabaseUrl,
      // Uploaded test photos never land in the development folder.
      UPLOAD_DIR: join(tmpdir(), "minotaur-test-uploads"),
    },
    globalSetup: "./test/globalSetup.ts",
    // All test files share one database.
    fileParallelism: false,
  },
});
