import { z } from "zod";
import { id } from "./common.js";

export const MAX_SECTOR_NAME_LENGTH = 60;

export const createSectorBody = z.object({
  name: z.string().trim().min(1).max(MAX_SECTOR_NAME_LENGTH),
});
export type CreateSectorBody = z.infer<typeof createSectorBody>;

// Replaces the whole sector.
export const updateSectorBody = createSectorBody;
export type UpdateSectorBody = z.infer<typeof updateSectorBody>;

export const sectorResponse = z.object({
  id,
  name: z.string(),
  // Routes in the sector that are not stripped.
  routeCount: z.number().int().min(0),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type SectorResponse = z.infer<typeof sectorResponse>;

export const listSectorsResponse = z.object({
  items: z.array(sectorResponse),
});
export type ListSectorsResponse = z.infer<typeof listSectorsResponse>;

export const sectorParams = z.object({ id });
export type SectorParams = z.infer<typeof sectorParams>;
