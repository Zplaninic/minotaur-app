import {
  createGradeBandBody,
  gradeBandParams,
  gradeBandResponse,
  listGradeBandsResponse,
  updateGradeBandBody,
} from "@repo/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { createGradeBand, deleteGradeBand, listGradeBands, updateGradeBand } from "../services/gradeBands.js";
import { actorOf, orgIdOf } from "./actor.js";
import { guardedErrorResponses } from "./responses.js";

export const gradeBandRoutes: FastifyPluginAsync = async (app) => {
  const routes = app.withTypeProvider<ZodTypeProvider>();

  routes.get(
    "/",
    {
      onRequest: app.requireAbility("read", "GradeBand"),
      schema: { response: { 200: listGradeBandsResponse, ...guardedErrorResponses() } },
    },
    async (request) => listGradeBands(app.db, orgIdOf(request)),
  );

  routes.post(
    "/",
    {
      onRequest: app.requireAbility("create", "GradeBand"),
      schema: { body: createGradeBandBody, response: { 201: gradeBandResponse, ...guardedErrorResponses(400, 409) } },
    },
    async (request, reply) => reply.status(201).send(await createGradeBand(app.db, actorOf(request), request.body)),
  );

  routes.put(
    "/:id",
    {
      onRequest: app.requireAbility("update", "GradeBand"),
      schema: {
        params: gradeBandParams,
        body: updateGradeBandBody,
        response: { 200: gradeBandResponse, ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request) => updateGradeBand(app.db, actorOf(request), request.params.id, request.body),
  );

  routes.delete(
    "/:id",
    {
      onRequest: app.requireAbility("delete", "GradeBand"),
      schema: { params: gradeBandParams, response: { 204: z.undefined(), ...guardedErrorResponses(400, 404) } },
    },
    async (request, reply) => {
      await deleteGradeBand(app.db, actorOf(request), request.params.id);
      return reply.status(204).send();
    },
  );
};
