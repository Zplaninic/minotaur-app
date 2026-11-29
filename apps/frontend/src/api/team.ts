import type { AddTeamMemberBody, SetTeamMemberPasswordBody, UpdateTeamMemberBody } from "@repo/shared";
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

// Everyone who can log in.
export const useTeam = () => useQuery(teamQueries.list(api));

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

export const useUpdateTeamMember = (memberId: string) =>
  useTeamChange((body: UpdateTeamMemberBody) => updateTeamMember(api, memberId, body));

export const useRemoveTeamMember = () => useTeamChange((memberId: string) => removeTeamMember(api, memberId));

// A new password ends the member's sessions. For the logged-in member that
// includes this one, so the app asks who is logged in again.
export const useSetTeamMemberPassword = (memberId: string, isSelf: boolean) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SetTeamMemberPasswordBody) => setTeamMemberPassword(api, memberId, body),
    onSuccess: async () => {
      if (isSelf) {
        await queryClient.invalidateQueries({ queryKey: authKeys.me() });
      }
    },
  });
};
