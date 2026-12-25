import { loginBody, loginResponse, signupBody } from "@repo/shared";
import type { SessionTransport } from "@repo/shared";
import type { FastifyPluginAsync, FastifyReply } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { deleteSession, SESSION_COOKIE } from "../auth/sessions.js";
import { sessionCookieOptions } from "../plugins/auth.js";
import { login, signup, type LoginResult } from "../services/auth.js";
import { errorResponses, guardedErrorResponses } from "./responses.js";

// Brute-force protection for the open routes, per client IP address.
const LOGIN_RATE_LIMIT = { max: 5, timeWindow: "1 minute" };
// Signing up is done once per person, but a gym's Wi-Fi puts everyone who
// scans the signup code behind one address.
const SIGNUP_RATE_LIMIT = { max: 50, timeWindow: "1 hour" };

// The token travels in the body for the "token" transport, else in a cookie.
const startSession = (reply: FastifyReply, transport: SessionTransport, result: LoginResult) => {
  if (transport === "token") {
    return { me: result.me, token: result.token, expiresAt: result.expiresAt.toISOString() };
  }
  reply.setCookie(SESSION_COOKIE, result.token, sessionCookieOptions(result.expiresAt));
  return { me: result.me };
};

export const authRoutes: FastifyPluginAsync = async (app) => {
  const routes = app.withTypeProvider<ZodTypeProvider>();

  routes.post(
    "/login",
    {
      config: { rateLimit: LOGIN_RATE_LIMIT },
      schema: {
        body: loginBody,
        response: { 200: loginResponse, ...errorResponses(400, 401, 429, 500) },
      },
    },
    async (request, reply) => {
      const result = await login(app.db, request.body, new Date());
      return startSession(reply, request.body.transport, result);
    },
  );

  // Open like login: anyone with the gym's signup link makes a climber account.
  routes.post(
    "/signup",
    {
      config: { rateLimit: SIGNUP_RATE_LIMIT },
      schema: {
        body: signupBody,
        response: { 201: loginResponse, ...errorResponses(400, 429, 500) },
      },
    },
    async (request, reply) => {
      const { transport, ...body } = request.body;
      const result = await signup(app.db, body, new Date());
      return startSession(reply.status(201), transport, result);
    },
  );

  routes.post(
    "/logout",
    {
      onRequest: app.requireSession,
      schema: { response: { 204: z.undefined(), ...guardedErrorResponses() } },
    },
    async (request, reply) => {
      if (request.auth) {
        await deleteSession(app.db, request.auth.token);
      }
      reply.clearCookie(SESSION_COOKIE, { path: "/" });
      return reply.status(204).send();
    },
  );
};
