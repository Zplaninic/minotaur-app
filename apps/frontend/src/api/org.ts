import { orgKeys, orgQueries, resetJoinCode } from "@repo/shared/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";

// The code in the org's signup link.
export const useJoinCode = () => useQuery(orgQueries.joinCode(api));

export const useResetJoinCode = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => resetJoinCode(api),
    onSuccess: (result) => {
      queryClient.setQueryData(orgKeys.joinCode(), result);
    },
  });
};
