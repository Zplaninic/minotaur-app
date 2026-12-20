import { listSectorsResponse, sectorResponse, type CreateSectorBody, type SectorResponse, type UpdateSectorBody } from "../types/sector.js";
import type { ApiClient } from "./apiClient.js";
import { routeKeys } from "./routes.js";

export const sectorKeys = {
  all: ["sectors"] as const,
  list: () => [...sectorKeys.all, "list"] as const,
};

const sectorPath = (sectorId: string): string => `/sectors/${encodeURIComponent(sectorId)}`;

export const sectorQueries = {
  list: (api: ApiClient) => ({
    queryKey: sectorKeys.list(),
    queryFn: () => api.fetch("/sectors", listSectorsResponse),
  }),
};

export const createSector = (api: ApiClient, body: CreateSectorBody): Promise<SectorResponse> =>
  api.fetch("/sectors", sectorResponse, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const updateSector = (api: ApiClient, sectorId: string, body: UpdateSectorBody): Promise<SectorResponse> =>
  api.fetch(sectorPath(sectorId), sectorResponse, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

// Routes show their sector's name.
export const keysToInvalidateAfterSectorChange = [sectorKeys.all, routeKeys.all] as const;
