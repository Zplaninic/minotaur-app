import type { LinkClimberMemberBody, SetUserPasswordBody } from "@repo/shared";
import {
  archiveClimber,
  climberQueries,
  eraseClimber,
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

// Climbers whose account was removed and whose data is still stored.
export const useArchivedClimbers = () => useQuery(climberQueries.archived(api));

// The name also shows on routes and in the log, so everything is asked for anew.
export const useEraseClimber = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => eraseClimber(api, userId),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
    },
  });
};

// Nothing a list shows changes with a password.
export const useSetClimberPassword = (userId: string) =>
  useMutation({ mutationFn: (body: SetUserPasswordBody) => setClimberPassword(api, userId, body) });
