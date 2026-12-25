import {
  holdColorResponse,
  listHoldColorsResponse,
  type CreateHoldColorBody,
  type HoldColorResponse,
  type UpdateHoldColorBody,
} from "../types/holdColor.js";
import type { ApiClient } from "./apiClient.js";
import { routeKeys } from "./routes.js";

export const holdColorKeys = {
  all: ["holdColors"] as const,
  list: () => [...holdColorKeys.all, "list"] as const,
};

const holdColorPath = (holdColorId: string): string => `/hold-colors/${encodeURIComponent(holdColorId)}`;

export const holdColorQueries = {
  list: (api: ApiClient) => ({
    queryKey: holdColorKeys.list(),
    queryFn: () => api.fetch("/hold-colors", listHoldColorsResponse),
  }),
};

export const createHoldColor = (api: ApiClient, body: CreateHoldColorBody): Promise<HoldColorResponse> =>
  api.fetch("/hold-colors", holdColorResponse, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const updateHoldColor = (
  api: ApiClient,
  holdColorId: string,
  body: UpdateHoldColorBody,
): Promise<HoldColorResponse> =>
  api.fetch(holdColorPath(holdColorId), holdColorResponse, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

// Routes show their hold color.
export const keysToInvalidateAfterHoldColorChange = [holdColorKeys.all, routeKeys.all] as const;
