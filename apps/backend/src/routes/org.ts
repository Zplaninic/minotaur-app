import { joinCodeResponse } from "@repo/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getJoinCode, resetJoinCode } from "../services/orgs.js";
import { actorOf, orgIdOf } from "./actor.js";
import { guardedErrorResponses } from "./responses.js";

// The logged-in user's org. Admins only.
export const orgRoutes: FastifyPluginAsync = async (app) => {
  const routes = app.withTypeProvider<ZodTypeProvider>();

  routes.get(
    "/join-code",
    {
      onRequest: app.requireAbility("read", "Org"),
      schema: { response: { 200: joinCodeResponse, ...guardedErrorResponses() } },
    },
    async (request) => getJoinCode(app.db, orgIdOf(request)),
  );

  routes.post(
    "/join-code",
    {
      onRequest: app.requireAbility("update", "Org"),
      schema: { response: { 200: joinCodeResponse, ...guardedErrorResponses() } },
    },
    async (request) => resetJoinCode(app.db, actorOf(request)),
  );
};
