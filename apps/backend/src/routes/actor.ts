import type { AppAbility } from "@repo/shared/auth";
import type { FastifyRequest } from "fastify";
import { AppError } from "../errors.js";
import type { Actor } from "../services/audit.js";

// The logged-in user making the request, with their org. Only called behind
// requireAbility or requireSession, so a missing session is a 401 like theirs.
export const actorOf = (request: FastifyRequest): Actor => {
  if (!request.auth) {
    throw new AppError("UNAUTHORIZED", 401, "Log in first");
  }
  return request.auth.actor;
};

// The org whose records the request may read.
export const orgIdOf = (request: FastifyRequest): number => actorOf(request).orgId;

// What the logged-in user may do, for routes whose answer depends on it.
export const abilityOf = (request: FastifyRequest): AppAbility => {
  if (!request.auth) {
    throw new AppError("UNAUTHORIZED", 401, "Log in first");
  }
  return request.auth.ability;
};
