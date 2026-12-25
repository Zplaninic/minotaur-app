import { joinCodeResponse, type JoinCodeResponse } from "../types/org.js";
import type { ApiClient } from "./apiClient.js";

export const orgKeys = {
  all: ["org"] as const,
  joinCode: () => [...orgKeys.all, "joinCode"] as const,
};

// Query options for TanStack Query: useQuery(orgQueries.joinCode(api)).
export const orgQueries = {
  joinCode: (api: ApiClient) => ({
    queryKey: orgKeys.joinCode(),
    queryFn: () => api.fetch("/org/join-code", joinCodeResponse),
  }),
};

// A new code; the old signup link stops working.
export const resetJoinCode = (api: ApiClient): Promise<JoinCodeResponse> =>
  api.fetch("/org/join-code", joinCodeResponse, { method: "POST" });

// The page climbers sign up on. origin is the web app's, e.g. https://app.example.com.
export const signupLink = (origin: string, joinCode: string): string =>
  `${origin}/signup?code=${encodeURIComponent(joinCode)}`;
