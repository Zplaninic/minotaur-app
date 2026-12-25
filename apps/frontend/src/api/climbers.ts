import type { LinkClimberMemberBody, SetUserPasswordBody } from "@repo/shared";
import {
  archiveClimber,
  climberQueries,
  keysToInvalidateAfterClimberChange,
  linkClimberMember,
  setClimberPassword,
} from "@repo/shared/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";

// The climbers who signed up with the gym's link.
export const useClimbers = () => useQuery(climberQueries.list(api));

const useClimberChange = <Input>(change: (input: Input) => Promise<unknown>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: async () => {
      await Promise.all(
        keysToInvalidateAfterClimberChange.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

export const useLinkClimberMember = (userId: string) =>
  useClimberChange((body: LinkClimberMemberBody) => linkClimberMember(api, userId, body));

export const useArchiveClimber = () => useClimberChange((userId: string) => archiveClimber(api, userId));

// Nothing a list shows changes with a password.
export const useSetClimberPassword = (userId: string) =>
  useMutation({ mutationFn: (body: SetUserPasswordBody) => setClimberPassword(api, userId, body) });
