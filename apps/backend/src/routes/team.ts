import {
  addTeamMemberBody,
  listTeamResponse,
  setTeamMemberPasswordBody,
  teamMemberParams,
  teamMemberResponse,
  updateTeamMemberBody,
} from "@repo/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { config } from "../config.js";
import { isoDateIn } from "../services/dates.js";
import {
  addTeamMember,
  listTeam,
  removeTeamMember,
  setTeamMemberPassword,
  updateTeamMember,
} from "../services/team.js";
import { actorOf, orgIdOf } from "./actor.js";
import { guardedErrorResponses } from "./responses.js";

const todayAtGym = (): string => isoDateIn(new Date(), config.GYM_TIME_ZONE);

// The members who can log in. Admins only.
export const teamRoutes: FastifyPluginAsync = async (app) => {
  const routes = app.withTypeProvider<ZodTypeProvider>();

  routes.get(
    "/",
    {
      onRequest: app.requireAbility("read", "Team"),
      schema: {
        response: { 200: listTeamResponse, ...guardedErrorResponses() },
      },
    },
    async (request) => listTeam(app.db, orgIdOf(request)),
  );

  routes.post(
    "/",
    {
      onRequest: app.requireAbility("create", "Team"),
      schema: {
        body: addTeamMemberBody,
        response: { 201: teamMemberResponse, ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request, reply) =>
      reply.status(201).send(await addTeamMember(app.db, actorOf(request), request.body, todayAtGym())),
  );

  routes.patch(
    "/:id",
    {
      onRequest: app.requireAbility("update", "Team"),
      schema: {
        params: teamMemberParams,
        body: updateTeamMemberBody,
        response: { 200: teamMemberResponse, ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request) => updateTeamMember(app.db, actorOf(request), request.params.id, request.body, todayAtGym()),
  );

  routes.put(
    "/:id/password",
    {
      onRequest: app.requireAbility("update", "Team"),
      schema: {
        params: teamMemberParams,
        body: setTeamMemberPasswordBody,
        response: { 204: z.undefined(), ...guardedErrorResponses(400, 404) },
      },
    },
    async (request, reply) => {
      await setTeamMemberPassword(app.db, actorOf(request), request.params.id, request.body);
      return reply.status(204).send();
    },
  );

  routes.delete(
    "/:id",
    {
      onRequest: app.requireAbility("delete", "Team"),
      schema: {
        params: teamMemberParams,
        response: { 204: z.undefined(), ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request, reply) => {
      await removeTeamMember(app.db, actorOf(request), request.params.id, todayAtGym());
      return reply.status(204).send();
    },
  );
};
