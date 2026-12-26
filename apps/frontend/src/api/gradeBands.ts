import type { CreateHoldColorBody } from "@repo/shared";
import {
  createHoldColor,
  holdColorQueries,
  keysToInvalidateAfterHoldColorChange,
  updateHoldColor,
} from "@repo/shared/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";

export const useHoldColors = () => useQuery(holdColorQueries.list(api));

// Adds a hold color, or replaces the one with holdColorId when one is given.
export const useSaveHoldColor = (holdColorId?: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateHoldColorBody) =>
      holdColorId === undefined ? createHoldColor(api, body) : updateHoldColor(api, holdColorId, body),
    onSuccess: async () => {
      await Promise.all(
        keysToInvalidateAfterHoldColorChange.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};
