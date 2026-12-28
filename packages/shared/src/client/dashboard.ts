import type { GroupResponse } from "../types/group.js";
import { dashboardResponse } from "../types/dashboard.js";
import type { ApiClient } from "./apiClient.js";

export const dashboardKeys = {
  all: ["dashboard"] as const,
};

// Query options for TanStack Query: useQuery(dashboardQueries.summary(api)).
export const dashboardQueries = {
  summary: (api: ApiClient) => ({
    queryKey: dashboardKeys.all,
    queryFn: () => api.fetch("/dashboard", dashboardResponse),
  }),
};

// The groups with a session today: the owner's own first, then by start time.
export const groupsTrainingToday = (
  groups: readonly GroupResponse[],
  todayGroupIds: readonly string[],
  ownerId: string | undefined,
): GroupResponse[] => {
  const isMine = (group: GroupResponse): number => (group.owner.id === ownerId ? 0 : 1);
  // filter returns a new array, so sorting it in place is safe; Hermes has no toSorted.
  return groups
    .filter((group) => todayGroupIds.includes(group.id))
    .sort((a, b) => isMine(a) - isMine(b) || a.from.localeCompare(b.from));
};

// The share of expected attendance that was marked, 0..1; undefined when nothing was expected.
export const attendanceRate = (attendance: { expected: number; attended: number }): number | undefined =>
  attendance.expected === 0 ? undefined : Math.min(attendance.attended / attendance.expected, 1);
