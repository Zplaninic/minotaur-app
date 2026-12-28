import { z } from "zod";
import {
  listTeamResponse,
  teamMemberResponse,
  type AddTeamMemberBody,
  type ListTeamResponse,
  type SetUserPasswordBody,
  type TeamMemberResponse,
  type UpdateTeamMemberBody,
} from "../types/team.js";
import type { ApiClient } from "./apiClient.js";
import { climberKeys } from "./climbers.js";
import { groupKeys } from "./groups.js";
import { memberKeys } from "./members.js";

export const teamKeys = {
  all: ["team"] as const,
  list: () => [...teamKeys.all, "list"] as const,
};

export const fetchTeam = (api: ApiClient): Promise<ListTeamResponse> => api.fetch("/team", listTeamResponse);

// Query options for TanStack Query: useQuery(teamQueries.list(api)).
export const teamQueries = {
  list: (api: ApiClient) => ({
    queryKey: teamKeys.list(),
    queryFn: () => fetchTeam(api),
  }),
};

const userPath = (userId: string): string => `/team/${encodeURIComponent(userId)}`;

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const addTeamMember = (api: ApiClient, body: AddTeamMemberBody): Promise<TeamMemberResponse> =>
  api.fetch("/team", teamMemberResponse, json("POST", body));

export const updateTeamMember = (
  api: ApiClient,
  userId: string,
  body: UpdateTeamMemberBody,
): Promise<TeamMemberResponse> => api.fetch(userPath(userId), teamMemberResponse, json("PATCH", body));

// The server answers 204 with no body.
export const setTeamMemberPassword = (api: ApiClient, userId: string, body: SetUserPasswordBody): Promise<undefined> =>
  api.fetch(`${userPath(userId)}/password`, z.undefined(), json("PUT", body));

// The user stays as a climber. The server answers 204 with no body.
export const removeTeamMember = (api: ApiClient, userId: string): Promise<undefined> =>
  api.fetch(userPath(userId), z.undefined(), { method: "DELETE" });

// A role change shows in the members list and the group owner pickers, a member
// who joins the team leaves their groups, and climbers join or leave the team.
export const keysToInvalidateAfterTeamChange = [teamKeys.all, memberKeys.all, groupKeys.all, climberKeys.all] as const;
