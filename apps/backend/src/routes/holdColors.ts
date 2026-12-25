import {
  createHoldColorBody,
  holdColorParams,
  holdColorResponse,
  listHoldColorsResponse,
  updateHoldColorBody,
} from "@repo/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { createHoldColor, listHoldColors, updateHoldColor } from "../services/holdColors.js";
import { actorOf, orgIdOf } from "./actor.js";
import { guardedErrorResponses } from "./responses.js";

export const holdColorRoutes: FastifyPluginAsync = async (app) => {
  const routes = app.withTypeProvider<ZodTypeProvider>();

  routes.get(
    "/",
    {
      onRequest: app.requireAbility("read", "HoldColor"),
      schema: { response: { 200: listHoldColorsResponse, ...guardedErrorResponses() } },
    },
    async (request) => listHoldColors(app.db, orgIdOf(request)),
  );

  routes.post(
    "/",
    {
      onRequest: app.requireAbility("create", "HoldColor"),
      schema: { body: createHoldColorBody, response: { 201: holdColorResponse, ...guardedErrorResponses(400, 409) } },
    },
    async (request, reply) => reply.status(201).send(await createHoldColor(app.db, actorOf(request), request.body)),
  );

  routes.put(
    "/:id",
    {
      onRequest: app.requireAbility("update", "HoldColor"),
      schema: {
        params: holdColorParams,
        body: updateHoldColorBody,
        response: { 200: holdColorResponse, ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request) => updateHoldColor(app.db, actorOf(request), request.params.id, request.body),
  );
};
