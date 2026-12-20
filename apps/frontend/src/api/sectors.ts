import type { CreateSectorBody } from "@repo/shared";
import { createSector, keysToInvalidateAfterSectorChange, sectorQueries, updateSector } from "@repo/shared/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";

export const useSectors = () => useQuery(sectorQueries.list(api));

// Adds a sector, or renames the sector with sectorId when one is given.
export const useSaveSector = (sectorId?: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSectorBody) =>
      sectorId === undefined ? createSector(api, body) : updateSector(api, sectorId, body),
    onSuccess: async () => {
      await Promise.all(keysToInvalidateAfterSectorChange.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
};
