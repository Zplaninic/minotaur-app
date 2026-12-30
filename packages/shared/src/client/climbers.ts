import { z } from "zod";
import {
  climberResponse,
  listArchivedClimbersResponse,
  listClimbersResponse,
  type ClimberResponse,
  type LinkClimberMemberBody,
} from "../types/climber.js";
import type { SetUserPasswordBody } from "../types/team.js";
import type { ApiClient } from "./apiClient.js";
import { memberKeys } from "./members.js";

export const climberKeys = {
  all: ["climbers"] as const,
  list: () => [...climberKeys.all, "list"] as const,
  archived: () => [...climberKeys.all, "archived"] as const,
};

// Query options for TanStack Query: useQuery(climberQueries.list(api)).
export const climberQueries = {
  list: (api: ApiClient) => ({
    queryKey: climberKeys.list(),
    queryFn: () => api.fetch("/climbers", listClimbersResponse),
  }),
  archived: (api: ApiClient) => ({
    queryKey: climberKeys.archived(),
    queryFn: () => api.fetch("/climbers/archived", listArchivedClimbersResponse),
  }),
};

const climberPath = (userId: string): string => `/climbers/${encodeURIComponent(userId)}`;

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const linkClimberMember = (api: ApiClient, userId: string, body: LinkClimberMemberBody): Promise<ClimberResponse> =>
  api.fetch(`${climberPath(userId)}/member`, climberResponse, json("PUT", body));

// The server answers 204 with no body.
export const setClimberPassword = (api: ApiClient, userId: string, body: SetUserPasswordBody): Promise<undefined> =>
  api.fetch(`${climberPath(userId)}/password`, z.undefined(), json("PUT", body));

// The climber can no longer log in; their logs stay. The server answers 204 with no body.
export const archiveClimber = (api: ApiClient, userId: string): Promise<undefined> =>
  api.fetch(climberPath(userId), z.undefined(), { method: "DELETE" });

// Removes a removed account's name, email and comments for good. The server answers 204 with no body.
export const eraseClimber = (api: ApiClient, userId: string): Promise<undefined> =>
  api.fetch(`${climberPath(userId)}/erase`, z.undefined(), { method: "POST" });

// A link shows on the member too.
export const keysToInvalidateAfterClimberChange = [climberKeys.all, memberKeys.all] as const;
