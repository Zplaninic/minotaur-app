import { availableParallelism } from "node:os";

// Capped so the workers' connection pools stay below Postgres' default limit of 100.
export const MAX_WORKERS = Math.min(6, availableParallelism());

// Each worker's database is dropped and recreated on every run, so its name
// must always be recognizable as a test database.
export const workerDatabase = (testDatabaseUrl: string, worker: number): { name: string; url: string } => {
  const url = new URL(testDatabaseUrl);
  const testName = url.pathname.slice(1);
  if (!/^[a-z0-9_]+_test$/.test(testName)) {
    throw new Error("The database in DATABASE_URL_TEST must have a lowercase name that ends with _test.");
  }
  const name = `${testName}_${worker}`;
  url.pathname = `/${name}`;
  return { name, url: url.toString() };
};
