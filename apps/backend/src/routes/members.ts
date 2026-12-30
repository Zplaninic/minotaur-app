import {
  createMemberBody,
  importMembersBody,
  importMembersResponse,
  listMembersQuery,
  listArchivedMembersResponse,
  listMembersResponse,
  memberDiscountResponse,
  memberEmailsQuery,
  memberEmailsResponse,
  memberHistoryResponse,
  memberMonthParams,
  memberParams,
  memberResponse,
  setMemberDiscountBody,
  setMemberNewBody,
  setMonthPaidBody,
  setMonthWaivedBody,
  updateMemberBody,
} from "@repo/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { config } from "../config.js";
import { AppError } from "../errors.js";
import { setMemberMonthPaid, setMemberMonthWaived } from "../services/attendance.js";
import { isoDateIn } from "../services/dates.js";
import { listMemberEmails } from "../services/memberEmails.js";
import { getMemberHistory } from "../services/memberHistory.js";
import { importMembers } from "../services/memberImport.js";
import {
  archiveMember,
  createMember,
  getMember,
  getMemberDiscount,
  listMembers,
  setMemberDiscount,
  setMemberNew,
  updateMember,
} from "../services/members.js";
import { eraseMember, listArchivedMembers } from "../services/memberErasure.js";
import { actorOf, orgIdOf } from "./actor.js";
import { guardedErrorResponses } from "./responses.js";

const todayAtGym = (): string => isoDateIn(new Date(), config.GYM_TIME_ZONE);

export const memberRoutes: FastifyPluginAsync = async (app) => {
  const routes = app.withTypeProvider<ZodTypeProvider>();

  routes.get(
    "/",
    {
      onRequest: app.requireAbility("read", "Member"),
      schema: {
        querystring: listMembersQuery,
        response: { 200: listMembersResponse, ...guardedErrorResponses(400) },
      },
    },
    async (request) => {
      // Who has not paid is payment data.
      if (request.query.unpaid && !request.auth?.ability.can("read", "Subscription")) {
        throw new AppError("FORBIDDEN", 403, "Not allowed");
      }
      return listMembers(app.db, orgIdOf(request), request.query, todayAtGym());
    },
  );

  routes.post(
    "/",
    {
      // A new member may bring new guardians and edit the details of existing ones.
      onRequest: [
        app.requireAbility("create", "Member"),
        app.requireAbility("create", "Guardian"),
        app.requireAbility("update", "Guardian"),
      ],
      schema: {
        body: createMemberBody,
        response: { 201: memberResponse, ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request, reply) =>
      reply.status(201).send(await createMember(app.db, actorOf(request), request.body, todayAtGym())),
  );

  routes.post(
    "/import",
    {
      // Imported members bring guardians and this month's subscriptions, which only admins set.
      onRequest: [
        app.requireAbility("create", "Member"),
        app.requireAbility("create", "Guardian"),
        app.requireAbility("manage", "Subscription"),
      ],
      schema: {
        body: importMembersBody,
        response: { 200: importMembersResponse, ...guardedErrorResponses(400, 404) },
      },
    },
    async (request) => importMembers(app.db, actorOf(request), request.body, todayAtGym()),
  );

  routes.get(
    "/emails",
    {
      // Takes contact data out of the app, and tells who has not paid.
      onRequest: [app.requireAbility("export", "Member"), app.requireAbility("read", "Subscription")],
      schema: {
        querystring: memberEmailsQuery,
        response: { 200: memberEmailsResponse, ...guardedErrorResponses(400, 404) },
      },
    },
    async (request) => listMemberEmails(app.db, orgIdOf(request), request.query, todayAtGym()),
  );

  routes.get(
    "/archived",
    {
      // Shows what they owe, so it takes both.
      onRequest: [app.requireAbility("delete", "Member"), app.requireAbility("read", "Subscription")],
      schema: { response: { 200: listArchivedMembersResponse, ...guardedErrorResponses() } },
    },
    async (request) => listArchivedMembers(app.db, orgIdOf(request), todayAtGym()),
  );

  routes.post(
    "/:id/erase",
    {
      onRequest: [app.requireAbility("delete", "Member"), app.requireAbility("read", "Subscription")],
      schema: {
        params: memberParams,
        response: { 204: z.undefined(), ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request, reply) => {
      const now = new Date();
      await eraseMember(app.db, actorOf(request), request.params.id, now, isoDateIn(now, config.GYM_TIME_ZONE));
      return reply.status(204).send();
    },
  );

  routes.get(
    "/:id",
    {
      onRequest: app.requireAbility("read", "Member"),
      schema: {
        params: memberParams,
        response: { 200: memberResponse, ...guardedErrorResponses(404) },
      },
    },
    async (request) => getMember(app.db, orgIdOf(request), request.params.id),
  );

  routes.get(
    "/:id/history",
    {
      // Subscriptions, payments and comments per month: what the attendance sheets show.
      onRequest: [app.requireAbility("read", "Member"), app.requireAbility("read", "Attendance")],
      schema: {
        params: memberParams,
        response: { 200: memberHistoryResponse, ...guardedErrorResponses(404) },
      },
    },
    async (request) =>
      getMemberHistory(app.db, orgIdOf(request), request.params.id, {
        withDiscounts: request.auth?.ability.can("read", "Subscription") === true,
      }),
  );

  routes.get(
    "/:id/discount",
    {
      // What a member pays is payment data.
      onRequest: [app.requireAbility("read", "Member"), app.requireAbility("read", "Subscription")],
      schema: {
        params: memberParams,
        response: { 200: memberDiscountResponse, ...guardedErrorResponses(404) },
      },
    },
    async (request) => getMemberDiscount(app.db, orgIdOf(request), request.params.id),
  );

  routes.put(
    "/:id/discount",
    {
      onRequest: [app.requireAbility("update", "Member"), app.requireAbility("update", "Subscription")],
      schema: {
        params: memberParams,
        body: setMemberDiscountBody,
        response: { 204: z.undefined(), ...guardedErrorResponses(400, 404) },
      },
    },
    async (request, reply) => {
      await setMemberDiscount(app.db, actorOf(request), request.params.id, request.body, todayAtGym());
      return reply.status(204).send();
    },
  );

  routes.put(
    "/:id/months/:month/paid",
    {
      // Trainers mark payments on their groups' sheets; this also reaches archived members and groups.
      onRequest: app.requireAbility("update", "Subscription"),
      schema: {
        params: memberMonthParams,
        body: setMonthPaidBody,
        response: { 204: z.undefined(), ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request, reply) => {
      const { id, month } = request.params;
      await setMemberMonthPaid(app.db, actorOf(request), { memberId: id, month }, request.body.paid);
      return reply.status(204).send();
    },
  );

  routes.put(
    "/:id/months/:month/waived",
    {
      onRequest: app.requireAbility("update", "Subscription"),
      schema: {
        params: memberMonthParams,
        body: setMonthWaivedBody,
        response: { 204: z.undefined(), ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request, reply) => {
      const { id, month } = request.params;
      await setMemberMonthWaived(app.db, actorOf(request), { memberId: id, month }, request.body);
      return reply.status(204).send();
    },
  );

  routes.put(
    "/:id",
    {
      // The edit may bring new guardians and edit the details of existing ones.
      onRequest: [
        app.requireAbility("update", "Member"),
        app.requireAbility("create", "Guardian"),
        app.requireAbility("update", "Guardian"),
      ],
      schema: {
        params: memberParams,
        body: updateMemberBody,
        response: { 200: memberResponse, ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request) => updateMember(app.db, actorOf(request), request.params.id, request.body, todayAtGym()),
  );

  routes.put(
    "/:id/new",
    {
      onRequest: app.requireAbility("update", "Member"),
      schema: {
        params: memberParams,
        body: setMemberNewBody,
        response: { 204: z.undefined(), ...guardedErrorResponses(400, 404) },
      },
    },
    async (request, reply) => {
      await setMemberNew(app.db, actorOf(request), request.params.id, request.body.isNew);
      return reply.status(204).send();
    },
  );

  routes.delete(
    "/:id",
    {
      onRequest: app.requireAbility("delete", "Member"),
      schema: {
        params: memberParams,
        response: { 204: z.undefined(), ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request, reply) => {
      const now = new Date();
      await archiveMember(
        app.db,
        actorOf(request),
        request.params.id,
        now,
        isoDateIn(now, config.GYM_TIME_ZONE),
      );
      return reply.status(204).send();
    },
  );
};
