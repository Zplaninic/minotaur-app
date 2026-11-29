import { memberHistoryResponse } from "../types/memberHistory.js";
import type { ApiClient } from "./apiClient.js";
import { attendanceKeys } from "./attendance.js";

// Under the attendance keys: every change to a roster, a tick, a subscription,
// a payment or a comment makes a member's history stale.
export const memberHistoryKeys = {
  detail: (memberId: string) => [...attendanceKeys.all, "memberHistory", memberId] as const,
};

// Query options for TanStack Query: useQuery(memberHistoryQueries.detail(api, memberId)).
export const memberHistoryQueries = {
  detail: (api: ApiClient, memberId: string) => ({
    queryKey: memberHistoryKeys.detail(memberId),
    queryFn: () => api.fetch(`/members/${encodeURIComponent(memberId)}/history`, memberHistoryResponse),
  }),
};
