import Fastify, { type FastifyInstance } from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import { config } from "./config.js";
import { authPlugin } from "./plugins/auth.js";
import { dbPlugin } from "./plugins/db.js";
import { errorHandlerPlugin } from "./plugins/errorHandler.js";
import { attendanceRoutes } from "./routes/attendance.js";
import { auditEventRoutes } from "./routes/auditEvents.js";
import { authRoutes } from "./routes/auth.js";
import { dashboardRoutes } from "./routes/dashboard.js";
import { enrollmentRequestRoutes } from "./routes/enrollmentRequests.js";
import { gradeBandRoutes } from "./routes/gradeBands.js";
import { groupRoutes } from "./routes/groups.js";
import { guardianRoutes } from "./routes/guardians.js";
import { memberRoutes } from "./routes/members.js";
import { meRoutes } from "./routes/me.js";
import { routeRoutes } from "./routes/routes.js";
import { discountRoutes } from "./routes/discounts.js";
import { subscriptionRoutes } from "./routes/subscriptions.js";
import { climberRoutes } from "./routes/climbers.js";
import { orgRoutes } from "./routes/org.js";
import { teamRoutes } from "./routes/team.js";

export const buildServer = async (): Promise<FastifyInstance> => {
  const app = Fastify({
    trustProxy: config.TRUST_PROXY,
    logger: {
      level: config.LOG_LEVEL,
      serializers: {
        // The default request serializer logs the client IP address and the
        // query string, both of which can be personal data.
        req: (request) => ({ method: request.method, path: request.url.split("?")[0] }),
      },
    },
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(errorHandlerPlugin);
  await app.register(dbPlugin);
  await app.register(authPlugin);

  await app.register(authRoutes, { prefix: "/auth" });
  await app.register(meRoutes, { prefix: "/me" });
  await app.register(guardianRoutes, { prefix: "/guardians" });
  await app.register(memberRoutes, { prefix: "/members" });
  await app.register(groupRoutes, { prefix: "/groups" });
  await app.register(attendanceRoutes, { prefix: "/groups" });
  await app.register(subscriptionRoutes, { prefix: "/subscriptions" });
  await app.register(discountRoutes, { prefix: "/discounts" });
  await app.register(dashboardRoutes, { prefix: "/dashboard" });
  await app.register(auditEventRoutes, { prefix: "/audit-events" });
  await app.register(enrollmentRequestRoutes, { prefix: "/enrollment-requests" });
  await app.register(teamRoutes, { prefix: "/team" });
  await app.register(climberRoutes, { prefix: "/climbers" });
  await app.register(orgRoutes, { prefix: "/org" });
  await app.register(gradeBandRoutes, { prefix: "/grade-bands" });
  await app.register(routeRoutes, { prefix: "/routes" });

  return app;
};
