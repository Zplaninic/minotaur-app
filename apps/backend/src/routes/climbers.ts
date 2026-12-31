import {
  climberParams,
  climberResponse,
  linkClimberMemberBody,
  listArchivedClimbersResponse,
  listClimbersResponse,
  setUserPasswordBody,
} from "@repo/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  archiveClimber,
  eraseClimber,
  linkClimberMember,
  listArchivedClimbers,
  listClimbers,
  setClimberPassword,
} from "../services/climbers.js";
import { actorOf, orgIdOf } from "./actor.js";
import { guardedErrorResponses } from "./responses.js";

// The accounts of climbers who signed up with the gym's link. Admins only.
export const climberRoutes: FastifyPluginAsync = async (app) => {
  const routes = app.withTypeProvider<ZodTypeProvider>();

  routes.get(
    "/",
    {
      onRequest: app.requireAbility("read", "Climber"),
      schema: { response: { 200: listClimbersResponse, ...guardedErrorResponses() } },
    },
    async (request) => listClimbers(app.db, orgIdOf(request)),
  );

  routes.get(
    "/archived",
    {
      onRequest: app.requireAbility("delete", "Climber"),
      schema: { response: { 200: listArchivedClimbersResponse, ...guardedErrorResponses() } },
    },
    async (request) => listArchivedClimbers(app.db, orgIdOf(request)),
  );

  routes.post(
    "/:id/erase",
    {
      onRequest: app.requireAbility("delete", "Climber"),
      schema: { params: climberParams, response: { 204: z.undefined(), ...guardedErrorResponses(400, 404) } },
    },
    async (request, reply) => {
      await eraseClimber(app.db, actorOf(request), request.params.id);
      return reply.status(204).send();
    },
  );

  routes.put(
    "/:id/member",
    {
      onRequest: app.requireAbility("update", "Climber"),
      schema: {
        params: climberParams,
        body: linkClimberMemberBody,
        response: { 200: climberResponse, ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request) => linkClimberMember(app.db, actorOf(request), request.params.id, request.body),
  );

  routes.put(
    "/:id/password",
    {
      onRequest: app.requireAbility("update", "Climber"),
      schema: {
        params: climberParams,
        body: setUserPasswordBody,
        response: { 204: z.undefined(), ...guardedErrorResponses(400, 404) },
      },
    },
    async (request, reply) => {
      await setClimberPassword(app.db, actorOf(request), request.params.id, request.body);
      return reply.status(204).send();
    },
  );

  routes.delete(
    "/:id",
    {
      onRequest: app.requireAbility("delete", "Climber"),
      schema: { params: climberParams, response: { 204: z.undefined(), ...guardedErrorResponses(400, 404) } },
    },
    async (request, reply) => {
      await archiveClimber(app.db, actorOf(request), request.params.id, new Date());
      return reply.status(204).send();
    },
  );
};
