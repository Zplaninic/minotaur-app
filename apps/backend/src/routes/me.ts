import { changePasswordBody, meResponse } from "@repo/shared";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { AppError } from "../errors.js";
import type { AuthContext } from "../plugins/auth.js";
import { changeOwnPassword } from "../services/logins.js";
import { errorResponses, guardedErrorResponses } from "./responses.js";

// Guessing the current password through a stolen session is limited like login.
const PASSWORD_RATE_LIMIT = { max: 5, timeWindow: "1 minute" };

const authOf = (request: FastifyRequest): AuthContext => {
  if (!request.auth) {
    throw new AppError("UNAUTHORIZED", 401, "Log in first");
  }
  return request.auth;
};

export const meRoutes: FastifyPluginAsync = async (app) => {
  const routes = app.withTypeProvider<ZodTypeProvider>();

  routes.get(
    "/",
    {
      onRequest: app.requireSession,
      schema: { response: { 200: meResponse, ...errorResponses(401, 500) } },
    },
    async (request) => authOf(request).me,
  );

  routes.put(
    "/password",
    {
      onRequest: app.requireSession,
      config: { rateLimit: PASSWORD_RATE_LIMIT },
      schema: {
        body: changePasswordBody,
        response: { 204: z.undefined(), ...guardedErrorResponses(400, 429) },
      },
    },
    async (request, reply) => {
      const auth = authOf(request);
      await changeOwnPassword(app.db, auth.actor, auth.token, request.body);
      return reply.status(204).send();
    },
  );
};
