import { z } from "zod";
import {
  listTeamResponse,
  teamMemberResponse,
  type AddTeamMemberBody,
  type SetTeamMemberPasswordBody,
  type TeamMemberResponse,
  type UpdateTeamMemberBody,
} from "../types/team.js";
import type { ApiClient } from "./apiClient.js";
import { groupKeys } from "./groups.js";
import { memberKeys } from "./members.js";

export const teamKeys = {
  all: ["team"] as const,
  list: () => [...teamKeys.all, "list"] as const,
};

// Query options for TanStack Query: useQuery(teamQueries.list(api)).
export const teamQueries = {
  list: (api: ApiClient) => ({
    queryKey: teamKeys.list(),
    queryFn: () => api.fetch("/team", listTeamResponse),
  }),
};

const memberPath = (memberId: string): string => `/team/${encodeURIComponent(memberId)}`;

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const addTeamMember = (api: ApiClient, body: AddTeamMemberBody): Promise<TeamMemberResponse> =>
  api.fetch("/team", teamMemberResponse, json("POST", body));

export const updateTeamMember = (
  api: ApiClient,
  memberId: string,
  body: UpdateTeamMemberBody,
): Promise<TeamMemberResponse> => api.fetch(memberPath(memberId), teamMemberResponse, json("PATCH", body));

// The server answers 204 with no body.
export const setTeamMemberPassword = (
  api: ApiClient,
  memberId: string,
  body: SetTeamMemberPasswordBody,
): Promise<undefined> => api.fetch(`${memberPath(memberId)}/password`, z.undefined(), json("PUT", body));

// The server answers 204 with no body.
export const removeTeamMember = (api: ApiClient, memberId: string): Promise<undefined> =>
  api.fetch(memberPath(memberId), z.undefined(), { method: "DELETE" });

// A role change shows in the members list and the trainer pickers, and a
// member who joins the team leaves their groups.
export const keysToInvalidateAfterTeamChange = [teamKeys.all, memberKeys.all, groupKeys.all] as const;
