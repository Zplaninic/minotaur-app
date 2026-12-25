import { loginBody, signupBody, type ChangePasswordBody, type LoginInput, type SignupInput } from "@repo/shared";
import { defineAbilityFor, emptyAbility, type AppAbility } from "@repo/shared/auth";
import { authKeys, authQueries, changePassword, login, logout, signup } from "@repo/shared/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "./client";

// The logged-in user; data is null when logged out.
export const useMe = () => useQuery({ ...authQueries.me(api), retry: false, staleTime: Infinity });

// What the logged-in user may do. Only for showing and hiding things: the backend decides.
export const useAbility = (): AppAbility => {
  const me = useMe();
  return useMemo(
    () => (me.data ? defineAbilityFor({ userId: me.data.userId, role: me.data.role }) : emptyAbility()),
    [me.data],
  );
};

export const useLogin = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => login(api, loginBody.parse({ ...input, transport: "cookie" })),
    onSuccess: (result) => {
      queryClient.setQueryData(authKeys.me(), result.me);
    },
  });
};

// A climber's own account, made with the gym's signup link. Logs them in.
export const useSignup = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SignupInput) => signup(api, signupBody.parse({ ...input, transport: "cookie" })),
    onSuccess: (result) => {
      queryClient.setQueryData(authKeys.me(), result.me);
    },
  });
};

export const useLogout = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => logout(api),
    // Logged out even if the request fails: the session cookie may already be gone.
    onSettled: () => {
      queryClient.clear();
      queryClient.setQueryData(authKeys.me(), null);
    },
  });
};

// Keeps this session, so nothing has to be refetched.
export const useChangePassword = () =>
  useMutation({ mutationFn: (body: ChangePasswordBody) => changePassword(api, body) });
