import { config } from "./config.js";
import { buildServer } from "./server.js";
import { deleteOldEnrollmentRequests } from "./services/enrollmentRequests.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const app = await buildServer();

const shutdown = async (): Promise<void> => {
  await app.close();
  process.exit(0);
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

const cleanUp = async (): Promise<void> => {
  try {
    const deleted = await deleteOldEnrollmentRequests(app.db, new Date());
    if (deleted > 0) {
      app.log.info({ deleted }, "deleted old enrollment requests");
    }
  } catch (error) {
    app.log.error({ err: error }, "failed to delete old enrollment requests");
  }
};

try {
  await app.listen({ host: config.HOST, port: config.PORT });
} catch (error) {
  app.log.error({ err: error }, "failed to start");
  process.exit(1);
}

// At every start and then once a day.
void cleanUp();
setInterval(() => void cleanUp(), DAY_MS).unref();
