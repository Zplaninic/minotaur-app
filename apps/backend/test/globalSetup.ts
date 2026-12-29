import { spawnSync } from "node:child_process";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { MAX_WORKERS, workerDatabase } from "./workerDatabase.js";

// Brings the test database up to the committed migrations, then gives every
// worker its own copy of it, before any test runs.
export default async function setup(): Promise<void> {
  const testDatabaseUrl = process.env["DATABASE_URL_TEST"];
  if (!testDatabaseUrl) {
    throw new Error("DATABASE_URL_TEST is not set.");
  }
  const result = spawnSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`Could not prepare the test database. Is it running (docker compose up -d)?\n${result.stderr}`);
  }
  await copyForWorkers(testDatabaseUrl);
}

const copyForWorkers = async (testDatabaseUrl: string): Promise<void> => {
  const template = new URL(testDatabaseUrl).pathname.slice(1);
  // Postgres only copies a database nobody is connected to, so connect to another one.
  const adminUrl = new URL(testDatabaseUrl);
  adminUrl.pathname = "/postgres";
  const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl.toString() }) });
  try {
    for (let worker = 1; worker <= MAX_WORKERS; worker++) {
      const { name } = workerDatabase(testDatabaseUrl, worker);
      // Database names cannot be query parameters. workerDatabase only
      // returns names made of lowercase letters, digits and underscores.
      await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}"`);
      await admin.$executeRawUnsafe(`CREATE DATABASE "${name}" TEMPLATE "${template}"`);
    }
  } finally {
    await admin.$disconnect();
  }
};
