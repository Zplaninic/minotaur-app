import fastifyMultipart from "@fastify/multipart";
import {
  createRouteBody,
  createRouteCommentBody,
  createRouteLogBody,
  listRouteCommentsResponse,
  listRouteLogsResponse,
  listRouteSettersQuery,
  listRouteSettersResponse,
  listRoutesQuery,
  listRoutesResponse,
  MAX_ROUTE_PHOTO_BYTES,
  replaceRouteHoldsBody,
  routeCommentParams,
  routeCommentResponse,
  routeDetailResponse,
  routeLogParams,
  routeLogResponse,
  routeParams,
  routePhotoQuery,
  routeResponse,
  updateRouteBody,
  updateRouteLogBody,
} from "@repo/shared";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { config } from "../config.js";
import { isoDateIn } from "../services/dates.js";
import { AppError } from "../errors.js";
import { setRoutePhoto, readRoutePhoto } from "../services/routePhotos.js";
import { createRouteComment, deleteRouteComment, listRouteComments } from "../services/routeComments.js";
import { createRouteLog, deleteRouteLog, listRouteLogs, updateRouteLog } from "../services/routeLogs.js";
import {
  createRoute,
  getRoute,
  listRoutes,
  listRouteSetters,
  replaceRouteHolds,
  stripRoute,
  unstripRoute,
  updateRoute,
} from "../services/routes.js";
import { abilityOf, actorOf, orgIdOf } from "./actor.js";
import { guardedErrorResponses } from "./responses.js";

const unreadablePhoto = (): AppError =>
  new AppError("VALIDATION_ERROR", 400, "Send one JPEG photo of at most 10 MB as multipart form data");

const isClientError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "statusCode" in error &&
  typeof error.statusCode === "number" &&
  error.statusCode >= 400 &&
  error.statusCode < 500;

// The one file of a multipart request. Anything the multipart parser refuses
// (not multipart, too large, too many parts) is a validation error.
const readPhotoUpload = async (request: FastifyRequest): Promise<Buffer> => {
  try {
    const file = await request.file();
    if (!file) {
      throw unreadablePhoto();
    }
    return await file.toBuffer();
  } catch (error) {
    if (error instanceof AppError || isClientError(error)) {
      throw error instanceof AppError ? error : unreadablePhoto();
    }
    throw error;
  }
};

const gymToday = (): string => isoDateIn(new Date(), config.GYM_TIME_ZONE);

export const routeRoutes: FastifyPluginAsync = async (app) => {
  await app.register(fastifyMultipart, {
    limits: { fileSize: MAX_ROUTE_PHOTO_BYTES, files: 1, fields: 0, parts: 1 },
  });

  const routes = app.withTypeProvider<ZodTypeProvider>();

  routes.get(
    "/",
    {
      onRequest: app.requireAbility("read", "Route"),
      schema: { querystring: listRoutesQuery, response: { 200: listRoutesResponse, ...guardedErrorResponses(400) } },
    },
    async (request) => listRoutes(app.db, actorOf(request), request.query),
  );

  routes.get(
    "/setters",
    {
      onRequest: app.requireAbility("read", "Route"),
      schema: {
        querystring: listRouteSettersQuery,
        response: { 200: listRouteSettersResponse, ...guardedErrorResponses(400) },
      },
    },
    async (request) => listRouteSetters(app.db, orgIdOf(request), request.query),
  );

  routes.post(
    "/",
    {
      onRequest: app.requireAbility("create", "Route"),
      schema: { body: createRouteBody, response: { 201: routeResponse, ...guardedErrorResponses(400, 404) } },
    },
    async (request, reply) => reply.status(201).send(await createRoute(app.db, actorOf(request), request.body, gymToday())),
  );

  routes.get(
    "/:id",
    {
      onRequest: app.requireAbility("read", "Route"),
      schema: { params: routeParams, response: { 200: routeDetailResponse, ...guardedErrorResponses(404) } },
    },
    async (request) => getRoute(app.db, actorOf(request), request.params.id),
  );

  routes.put(
    "/:id",
    {
      onRequest: app.requireAbility("update", "Route"),
      schema: {
        params: routeParams,
        body: updateRouteBody,
        response: { 200: routeResponse, ...guardedErrorResponses(400, 404) },
      },
    },
    async (request) => updateRoute(app.db, actorOf(request), request.params.id, request.body, gymToday()),
  );

  routes.post(
    "/:id/strip",
    {
      onRequest: app.requireAbility("update", "Route"),
      schema: { params: routeParams, response: { 200: routeResponse, ...guardedErrorResponses(404) } },
    },
    async (request) => stripRoute(app.db, actorOf(request), request.params.id, new Date()),
  );

  routes.post(
    "/:id/unstrip",
    {
      onRequest: app.requireAbility("update", "Route"),
      schema: { params: routeParams, response: { 200: routeResponse, ...guardedErrorResponses(404) } },
    },
    async (request) => unstripRoute(app.db, actorOf(request), request.params.id),
  );

  routes.put(
    "/:id/holds",
    {
      onRequest: app.requireAbility("update", "Route"),
      schema: {
        params: routeParams,
        body: replaceRouteHoldsBody,
        response: { 200: routeDetailResponse, ...guardedErrorResponses(400, 404) },
      },
    },
    async (request) => replaceRouteHolds(app.db, actorOf(request), request.params.id, request.body.holds),
  );

  // Multipart form data with one JPEG file; its body is read by the handler,
  // not validated by a schema.
  routes.put(
    "/:id/photo",
    {
      onRequest: app.requireAbility("update", "Route"),
      schema: { params: routeParams, response: { 200: routeDetailResponse, ...guardedErrorResponses(400, 404) } },
    },
    async (request) => {
      const photo = await readPhotoUpload(request);
      return setRoutePhoto(app.db, actorOf(request), config.UPLOAD_DIR, request.params.id, photo);
    },
  );

  routes.get(
    "/:id/photo",
    {
      onRequest: app.requireAbility("read", "Route"),
      schema: {
        params: routeParams,
        querystring: routePhotoQuery,
        response: { 200: z.instanceof(Buffer), ...guardedErrorResponses(400, 404) },
      },
    },
    async (request, reply) => {
      const photo = await readRoutePhoto(app.db, orgIdOf(request), config.UPLOAD_DIR, request.params.id, request.query.size);
      // The address carries the photo's version, so a cached copy never goes stale.
      return reply
        .header("Content-Type", "image/jpeg")
        .header("Cache-Control", "private, max-age=31536000, immutable")
        .header("X-Content-Type-Options", "nosniff")
        .send(photo);
    },
  );

  routes.get(
    "/:id/logs",
    {
      onRequest: app.requireAbility("read", "RouteLog"),
      schema: { params: routeParams, response: { 200: listRouteLogsResponse, ...guardedErrorResponses(404) } },
    },
    async (request) => listRouteLogs(app.db, actorOf(request), request.params.id),
  );

  routes.post(
    "/:id/logs",
    {
      onRequest: app.requireAbility("create", "RouteLog"),
      schema: {
        params: routeParams,
        body: createRouteLogBody,
        response: { 201: routeLogResponse, ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request, reply) =>
      reply.status(201).send(await createRouteLog(app.db, actorOf(request), request.params.id, request.body, new Date(), config.GYM_TIME_ZONE)),
  );

  routes.put(
    "/:id/logs/:logId",
    {
      onRequest: app.requireAbility("update", "RouteLog"),
      schema: {
        params: routeLogParams,
        body: updateRouteLogBody,
        response: { 200: routeLogResponse, ...guardedErrorResponses(400, 404, 409) },
      },
    },
    async (request) =>
      updateRouteLog(
        app.db,
        actorOf(request),
        request.params.id,
        request.params.logId,
        request.body,
        new Date(),
        config.GYM_TIME_ZONE,
      ),
  );

  routes.delete(
    "/:id/logs/:logId",
    {
      onRequest: app.requireAbility("delete", "RouteLog"),
      schema: { params: routeLogParams, response: { 204: z.undefined(), ...guardedErrorResponses(404) } },
    },
    async (request, reply) => {
      await deleteRouteLog(app.db, actorOf(request), request.params.id, request.params.logId);
      return reply.status(204).send();
    },
  );

  routes.get(
    "/:id/comments",
    {
      onRequest: app.requireAbility("read", "RouteComment"),
      schema: { params: routeParams, response: { 200: listRouteCommentsResponse, ...guardedErrorResponses(404) } },
    },
    async (request) => listRouteComments(app.db, orgIdOf(request), request.params.id),
  );

  routes.post(
    "/:id/comments",
    {
      onRequest: app.requireAbility("create", "RouteComment"),
      schema: {
        params: routeParams,
        body: createRouteCommentBody,
        response: { 201: routeCommentResponse, ...guardedErrorResponses(400, 404) },
      },
    },
    async (request, reply) =>
      reply.status(201).send(await createRouteComment(app.db, actorOf(request), request.params.id, request.body)),
  );

  routes.delete(
    "/:id/comments/:commentId",
    {
      onRequest: app.requireAbility("delete", "RouteComment"),
      schema: { params: routeCommentParams, response: { 204: z.undefined(), ...guardedErrorResponses(404) } },
    },
    async (request, reply) => {
      const anyOwner = abilityOf(request).can("delete", "OthersRouteComments");
      await deleteRouteComment(app.db, actorOf(request), request.params.id, request.params.commentId, anyOwner);
      return reply.status(204).send();
    },
  );
};
