import type { AddTeamMemberBody, SetUserPasswordBody, UpdateTeamMemberBody } from "@repo/shared";
import {
  addTeamMember,
  authKeys,
  keysToInvalidateAfterTeamChange,
  removeTeamMember,
  setTeamMemberPassword,
  teamQueries,
  updateTeamMember,
} from "@repo/shared/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";

// The trainers and admins.
export const useTeam = () => useQuery(teamQueries.list(api));

// The trainers, who can own a group.
export const useTrainers = () => useQuery(teamQueries.trainers(api));

const useTeamChange = <Input>(change: (input: Input) => Promise<unknown>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: async () => {
      await Promise.all(
        keysToInvalidateAfterTeamChange.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

export const useAddTeamMember = () => useTeamChange((body: AddTeamMemberBody) => addTeamMember(api, body));

export const useUpdateTeamMember = (userId: string) =>
  useTeamChange((body: UpdateTeamMemberBody) => updateTeamMember(api, userId, body));

export const useRemoveTeamMember = () => useTeamChange((userId: string) => removeTeamMember(api, userId));

// A new password ends the user's sessions. For the logged-in user that
// includes this one, so the app asks who is logged in again.
export const useSetTeamMemberPassword = (userId: string, isSelf: boolean) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SetUserPasswordBody) => setTeamMemberPassword(api, userId, body),
    onSuccess: async () => {
      if (isSelf) {
        await queryClient.invalidateQueries({ queryKey: authKeys.me() });
      }
    },
  });
};
