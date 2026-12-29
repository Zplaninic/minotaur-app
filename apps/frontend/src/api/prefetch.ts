import type { ListRouteSettersQuery, ListRoutesQuery, MeResponse, Month } from "@repo/shared";
import { defineAbilityFor, type Subject } from "@repo/shared/auth";
import {
  attendanceQueries,
  authKeys,
  authQueries,
  dashboardQueries,
  enrollmentRequestQueries,
  gradeBandQueries,
  groupQueries,
  hasPreviousMonth,
  memberHistoryQueries,
  memberQueries,
  routeQueries,
  shiftMonth,
  discountQueries,
  subscriptionQueries,
  teamQueries,
} from "@repo/shared/client";
import type { QueryClient } from "@tanstack/react-query";
import { memberListQuery, type MemberListSearch } from "../features/members/memberListSearch";
import { api } from "./client";
import { ENROLLMENTS_PAGE_SIZE } from "./enrollmentRequests";

// What each page shows first, requested while its link is pressed or its code
// loads instead of after it renders. Nothing here is awaited: a page always
// opens at once, and shows its own loading and error states.

// Before the login is known the request goes out anyway, next to the login
// check, which saves a round trip on a cold start; the backend decides.
const allowed = (queryClient: QueryClient, subject: Subject): boolean => {
  const me = queryClient.getQueryData<MeResponse | null>(authKeys.me());
  if (me === undefined) {
    return true;
  }
  return me !== null && defineAbilityFor({ userId: me.userId, role: me.role }).can("read", subject);
};

// Once per visit, as useMe asks it: a login change updates the cached answer.
export const prefetchMe = (queryClient: QueryClient): void => {
  void queryClient.prefetchQuery({ ...authQueries.me(api), retry: false, staleTime: Infinity });
};

export const prefetchHome = (queryClient: QueryClient): void => {
  // Climbers have no dashboard, so this one waits until the role is known.
  if (queryClient.getQueryData(authKeys.me()) && allowed(queryClient, "Attendance")) {
    void queryClient.prefetchQuery(dashboardQueries.summary(api));
    void queryClient.prefetchQuery(groupQueries.list(api));
  }
};

export const prefetchMembers = (queryClient: QueryClient, search: MemberListSearch): void => {
  if (allowed(queryClient, "Member")) {
    void queryClient.prefetchQuery(
      memberQueries.list(api, memberListQuery(search, allowed(queryClient, "Subscription"))),
    );
  }
};

export const prefetchMember = (queryClient: QueryClient, memberId: string): void => {
  if (allowed(queryClient, "Member")) {
    void queryClient.prefetchQuery(memberQueries.detail(api, memberId));
    void queryClient.prefetchQuery(memberHistoryQueries.detail(api, memberId));
  }
};

export const prefetchGroups = (queryClient: QueryClient): void => {
  if (allowed(queryClient, "Group")) {
    void queryClient.prefetchQuery(groupQueries.list(api));
  }
};

export const prefetchGroup = (queryClient: QueryClient, groupId: string): void => {
  if (allowed(queryClient, "Group")) {
    void queryClient.prefetchQuery(groupQueries.detail(api, groupId));
    void queryClient.prefetchQuery(groupQueries.members(api, groupId));
  }
};

export const prefetchAttendance = (queryClient: QueryClient, groupId: string, month: Month): void => {
  if (allowed(queryClient, "Attendance")) {
    void queryClient.prefetchQuery(groupQueries.detail(api, groupId));
    // Then the months beside it, for the arrows.
    void queryClient.prefetchQuery(attendanceQueries.month(api, groupId, month)).then(() => {
      const previous = hasPreviousMonth(month) ? [shiftMonth(month, -1)] : [];
      for (const near of [...previous, shiftMonth(month, 1)]) {
        void queryClient.prefetchQuery(attendanceQueries.month(api, groupId, near));
      }
    });
  }
};

export const prefetchRoutes = (
  queryClient: QueryClient,
  query: ListRoutesQuery,
  settersQuery: ListRouteSettersQuery,
): void => {
  if (allowed(queryClient, "Route")) {
    void queryClient.prefetchQuery(routeQueries.list(api, query));
    void queryClient.prefetchQuery(routeQueries.setters(api, settersQuery));
    void queryClient.prefetchQuery(gradeBandQueries.list(api));
  }
};

export const prefetchRoute = (queryClient: QueryClient, routeId: string): void => {
  if (allowed(queryClient, "Route")) {
    void queryClient.prefetchQuery(routeQueries.detail(api, routeId));
    void queryClient.prefetchQuery(routeQueries.logs(api, routeId));
    void queryClient.prefetchQuery(routeQueries.comments(api, routeId));
  }
};

export const prefetchRouteEdit = (queryClient: QueryClient, routeId: string): void => {
  if (allowed(queryClient, "Route")) {
    void queryClient.prefetchQuery(routeQueries.detail(api, routeId));
    void queryClient.prefetchQuery(routeQueries.setters(api));
  }
};

export const prefetchSubscriptions = (queryClient: QueryClient, month: Month): void => {
  if (allowed(queryClient, "Subscription")) {
    void queryClient.prefetchQuery(subscriptionQueries.list(api));
    void queryClient.prefetchQuery(discountQueries.list(api));
    void queryClient.prefetchQuery(subscriptionQueries.summary(api, month));
    void queryClient.prefetchQuery(subscriptionQueries.overdue(api));
  }
};

export const prefetchEnrollments = (queryClient: QueryClient): void => {
  if (allowed(queryClient, "EnrollmentRequest")) {
    void queryClient.prefetchQuery(
      enrollmentRequestQueries.list(api, { state: "open", page: 1, pageSize: ENROLLMENTS_PAGE_SIZE }),
    );
    void queryClient.prefetchQuery(groupQueries.list(api));
  }
};

export const prefetchTeam = (queryClient: QueryClient): void => {
  if (allowed(queryClient, "Team")) {
    void queryClient.prefetchQuery(teamQueries.list(api));
  }
};
