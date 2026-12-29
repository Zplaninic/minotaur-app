import { discountBody, discountParams, discountResponse, listDiscountsResponse } from "@repo/shared";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { config } from "../config.js";
import { isoDateIn } from "../services/dates.js";
import { createDiscount, listDiscounts, updateDiscount } from "../services/discounts.js";
import { actorOf, orgIdOf } from "./actor.js";
import { guardedErrorResponses } from "./responses.js";

// Discounts are part of what members pay, so the Subscription rules cover them.
export const discountRoutes: FastifyPluginAsync = async (app) => {
  const routes = app.withTypeProvider<ZodTypeProvider>();

  routes.get(
    "/",
    {
      onRequest: app.requireAbility("read", "Subscription"),
      schema: {
        response: { 200: listDiscountsResponse, ...guardedErrorResponses() },
      },
    },
    async (request) => listDiscounts(app.db, orgIdOf(request)),
  );

  routes.post(
    "/",
    {
      onRequest: app.requireAbility("create", "Subscription"),
      schema: {
        body: discountBody,
        response: { 201: discountResponse, ...guardedErrorResponses(400, 409) },
      },
    },
    async (request, reply) => reply.status(201).send(await createDiscount(app.db, actorOf(request), request.body)),
  );

  routes.put(
    "/:id",
    {
      onRequest: app.requireAbility("update", "Subscription"),
      schema: {
        params: discountParams,
        body: discountBody,
        response: { 200: discountResponse, ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request) =>
      updateDiscount(
        app.db,
        actorOf(request),
        request.params.id,
        request.body,
        isoDateIn(new Date(), config.GYM_TIME_ZONE),
      ),
  );
};
