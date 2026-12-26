import { z } from "zod";
import {
  gradeBandResponse,
  listGradeBandsResponse,
  type CreateGradeBandBody,
  type GradeBandResponse,
  type UpdateGradeBandBody,
} from "../types/gradeBand.js";
import type { ApiClient } from "./apiClient.js";
import { routeKeys } from "./routes.js";

export const gradeBandKeys = {
  all: ["gradeBands"] as const,
  list: () => [...gradeBandKeys.all, "list"] as const,
};

const gradeBandPath = (gradeBandId: string): string => `/grade-bands/${encodeURIComponent(gradeBandId)}`;

export const gradeBandQueries = {
  list: (api: ApiClient) => ({
    queryKey: gradeBandKeys.list(),
    queryFn: () => api.fetch("/grade-bands", listGradeBandsResponse),
  }),
};

export const createGradeBand = (api: ApiClient, body: CreateGradeBandBody): Promise<GradeBandResponse> =>
  api.fetch("/grade-bands", gradeBandResponse, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const updateGradeBand = (
  api: ApiClient,
  gradeBandId: string,
  body: UpdateGradeBandBody,
): Promise<GradeBandResponse> =>
  api.fetch(gradeBandPath(gradeBandId), gradeBandResponse, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

// The server answers 204 with no body.
export const deleteGradeBand = (api: ApiClient, gradeBandId: string): Promise<undefined> =>
  api.fetch(gradeBandPath(gradeBandId), z.undefined(), { method: "DELETE" });

// Routes show their grade band.
export const keysToInvalidateAfterGradeBandChange = [gradeBandKeys.all, routeKeys.all] as const;
