import { createSectorBody, listSectorsResponse, sectorParams, sectorResponse, updateSectorBody } from "@repo/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { createSector, listSectors, updateSector } from "../services/sectors.js";
import { actorOf, orgIdOf } from "./actor.js";
import { guardedErrorResponses } from "./responses.js";

export const sectorRoutes: FastifyPluginAsync = async (app) => {
  const routes = app.withTypeProvider<ZodTypeProvider>();

  routes.get(
    "/",
    {
      onRequest: app.requireAbility("read", "Sector"),
      schema: { response: { 200: listSectorsResponse, ...guardedErrorResponses() } },
    },
    async (request) => listSectors(app.db, orgIdOf(request)),
  );

  routes.post(
    "/",
    {
      onRequest: app.requireAbility("create", "Sector"),
      schema: { body: createSectorBody, response: { 201: sectorResponse, ...guardedErrorResponses(400, 409) } },
    },
    async (request, reply) => reply.status(201).send(await createSector(app.db, actorOf(request), request.body)),
  );

  routes.put(
    "/:id",
    {
      onRequest: app.requireAbility("update", "Sector"),
      schema: {
        params: sectorParams,
        body: updateSectorBody,
        response: { 200: sectorResponse, ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request) => updateSector(app.db, actorOf(request), request.params.id, request.body),
  );
};
