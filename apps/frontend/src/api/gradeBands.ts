import type { CreateGradeBandBody } from "@repo/shared";
import {
  createGradeBand,
  deleteGradeBand,
  gradeBandQueries,
  keysToInvalidateAfterGradeBandChange,
  updateGradeBand,
} from "@repo/shared/client";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api } from "./client";

export const useGradeBands = () => useQuery(gradeBandQueries.list(api));

const invalidate = (queryClient: QueryClient) =>
  Promise.all(keysToInvalidateAfterGradeBandChange.map((queryKey) => queryClient.invalidateQueries({ queryKey })));

// Adds a band, or replaces the one with gradeBandId when one is given.
export const useSaveGradeBand = (gradeBandId?: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateGradeBandBody) =>
      gradeBandId === undefined ? createGradeBand(api, body) : updateGradeBand(api, gradeBandId, body),
    onSuccess: () => invalidate(queryClient),
  });
};

export const useDeleteGradeBand = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (gradeBandId: string) => deleteGradeBand(api, gradeBandId),
    onSuccess: () => invalidate(queryClient),
  });
};
