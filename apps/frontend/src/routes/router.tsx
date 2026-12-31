import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
  type RouterHistory,
} from "@tanstack/react-router";
import { month } from "@repo/shared";
import { toIsoDate } from "@repo/shared/client";
import type { QueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  prefetchAttendance,
  prefetchEnrollments,
  prefetchGroup,
  prefetchGroups,
  prefetchHome,
  prefetchMe,
  prefetchMember,
  prefetchMembers,
  prefetchRoute,
  prefetchRouteEdit,
  prefetchRoutes,
  prefetchSubscriptions,
  prefetchTeam,
} from "../api/prefetch";
import { AppLayout } from "./AppLayout";
import { NotFoundPage } from "./NotFoundPage";
import { PagePending } from "./PagePending";
import { RootPage } from "./RootPage";
import type { MessageKey } from "../lib/messages";
import { memberListSearch } from "../features/members/memberListSearch";
import { routeListQuery, routeListSearch, ROUTE_SETTERS_QUERY } from "../features/routes/routeListSearch";

type RouterContext = {
  // Where the loaders put the data they fetch ahead; without one they do nothing.
  queryClient: QueryClient | undefined;
};

const today = () => toIsoDate(new Date());

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: RootPage,
  notFoundComponent: NotFoundPage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  staticData: { title: "login.title" },
  validateSearch: z.object({ redirect: z.string().optional() }),
  component: lazyRouteComponent(() => import("./LoginPage"), "LoginPage"),
});

// A climber's own account, from the gym's signup link: /signup?code=...
const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/signup",
  staticData: { title: "signup.title" },
  validateSearch: z.object({ code: z.string().optional().catch(undefined) }),
  component: lazyRouteComponent(() => import("./SignupPage"), "SignupPage"),
});

// Pathless layout: every page below needs a login.
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  // The login check starts next to the page's code instead of after it.
  loader: ({ context }) => {
    if (context.queryClient) {
      prefetchMe(context.queryClient);
    }
  },
  component: AppLayout,
});

const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/",
  staticData: { title: "app.name" },
  loader: ({ context }) => {
    if (context.queryClient) {
      prefetchHome(context.queryClient);
    }
  },
  component: lazyRouteComponent(() => import("./HomePage"), "HomePage"),
});

const membersRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/members",
  staticData: { title: "nav.members" },
  validateSearch: memberListSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => {
    if (context.queryClient) {
      prefetchMembers(context.queryClient, deps);
    }
  },
  component: lazyRouteComponent(() => import("./MembersPage"), "MembersPage"),
});

const memberRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/members/$memberId",
  staticData: { title: "pageTitle.member" },
  loader: ({ context, params }) => {
    if (context.queryClient) {
      prefetchMember(context.queryClient, params.memberId);
    }
  },
  component: lazyRouteComponent(() => import("./MemberPage"), "MemberPage"),
});

const groupsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/groups",
  staticData: { title: "nav.groups" },
  loader: ({ context }) => {
    if (context.queryClient) {
      prefetchGroups(context.queryClient);
    }
  },
  component: lazyRouteComponent(() => import("./GroupsPage"), "GroupsPage"),
});

const groupRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/groups/$groupId",
  staticData: { title: "pageTitle.group" },
  loader: ({ context, params }) => {
    if (context.queryClient) {
      prefetchGroup(context.queryClient, params.groupId);
    }
  },
  component: lazyRouteComponent(() => import("./GroupPage"), "GroupPage"),
});

// Climbing routes and boulders on the gym's walls.
const climbingRoutesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/routes",
  staticData: { title: "nav.routes" },
  validateSearch: routeListSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => {
    if (context.queryClient) {
      prefetchRoutes(context.queryClient, routeListQuery(deps, today()), ROUTE_SETTERS_QUERY);
    }
  },
  component: lazyRouteComponent(() => import("./RoutesPage"), "RoutesPage"),
});

// The old address of the grade colors, for bookmarks.
const climbingRouteSetupRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/routes/setup",
  beforeLoad: () => {
    throw redirect({ to: "/settings/grade-colors", replace: true });
  },
});

const climbingRouteRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/routes/$routeId",
  staticData: { title: "pageTitle.route" },
  loader: ({ context, params }) => {
    if (context.queryClient) {
      prefetchRoute(context.queryClient, params.routeId);
    }
  },
  component: lazyRouteComponent(() => import("./RoutePage"), "RoutePage"),
});

const climbingRouteEditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/routes/$routeId/edit",
  staticData: { title: "route.edit" },
  loader: ({ context, params }) => {
    if (context.queryClient) {
      prefetchRouteEdit(context.queryClient, params.routeId);
    }
  },
  component: lazyRouteComponent(() => import("./RouteEditPage"), "RouteEditPage"),
});

const subscriptionsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/subscriptions",
  staticData: { title: "nav.subscriptions" },
  loader: ({ context }) => {
    if (context.queryClient) {
      prefetchSubscriptions(context.queryClient, today().slice(0, 7));
    }
  },
  component: lazyRouteComponent(() => import("./SubscriptionsPage"), "SubscriptionsPage"),
});

const enrollmentsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/enrollments",
  staticData: { title: "enrollments.title" },
  loader: ({ context }) => {
    if (context.queryClient) {
      prefetchEnrollments(context.queryClient);
    }
  },
  component: lazyRouteComponent(() => import("./EnrollmentsPage"), "EnrollmentsPage"),
});

// A missing or malformed month means the current one.
const attendanceRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/groups/$groupId/attendance",
  staticData: { title: "attendance.title" },
  validateSearch: z.object({ month: month.optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ month: search.month }),
  loader: ({ context, params, deps }) => {
    if (context.queryClient) {
      prefetchAttendance(context.queryClient, params.groupId, deps.month ?? today().slice(0, 7));
    }
  },
  component: lazyRouteComponent(() => import("./AttendancePage"), "AttendancePage"),
});

// The logged-in user's own account, for every role.
const accountRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/account",
  staticData: { title: "account.title" },
  component: lazyRouteComponent(() => import("./AccountPage"), "AccountPage"),
});

// Admin settings, one child route per section.
const settingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/settings",
  staticData: { title: "settings.title" },
  component: lazyRouteComponent(() => import("./SettingsPage"), "SettingsPage"),
});

const settingsIndexRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/settings/team", replace: true });
  },
});

const settingsTeamRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "team",
  staticData: { title: "settings.team" },
  loader: ({ context }) => {
    if (context.queryClient) {
      prefetchTeam(context.queryClient);
    }
  },
  component: lazyRouteComponent(() => import("./SettingsTeamPage"), "SettingsTeamPage"),
});

const settingsClimbersRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "climbers",
  staticData: { title: "settings.climbers" },
  component: lazyRouteComponent(() => import("./SettingsClimbersPage"), "SettingsClimbersPage"),
});

const settingsArchivedMembersRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "archived-members",
  staticData: { title: "settings.archivedMembers" },
  component: lazyRouteComponent(() => import("./SettingsArchivedMembersPage"), "SettingsArchivedMembersPage"),
});

const settingsActivityRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "activity",
  staticData: { title: "settings.activity" },
  component: lazyRouteComponent(() => import("./ActivityPage"), "ActivityPage"),
});

const settingsSignupRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "signup",
  staticData: { title: "settings.signup" },
  component: lazyRouteComponent(() => import("./SettingsSignupPage"), "SettingsSignupPage"),
});

const settingsGradeColorsRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "grade-colors",
  staticData: { title: "settings.gradeColors" },
  component: lazyRouteComponent(() => import("./SettingsGradeColorsPage"), "SettingsGradeColorsPage"),
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  signupRoute,
  appRoute.addChildren([
    homeRoute,
    membersRoute,
    memberRoute,
    groupsRoute,
    groupRoute,
    attendanceRoute,
    climbingRoutesRoute,
    climbingRouteSetupRoute,
    climbingRouteRoute,
    climbingRouteEditRoute,
    subscriptionsRoute,
    enrollmentsRoute,
    accountRoute,
    settingsRoute.addChildren([settingsIndexRoute, settingsTeamRoute, settingsClimbersRoute, settingsArchivedMembersRoute, settingsSignupRoute, settingsGradeColorsRoute, settingsActivityRoute]),
  ]),
]);

type AppRouterOptions = { history?: RouterHistory; queryClient?: QueryClient };

export const createAppRouter = ({ history, queryClient }: AppRouterOptions = {}) =>
  createRouter({
    routeTree,
    context: { queryClient },
    // Pointing at a link, or touching it, already loads its page.
    defaultPreload: "intent",
    // A page whose code takes longer than this shows a loader instead of the old page.
    defaultPendingComponent: PagePending,
    defaultPendingMs: 500,
    defaultPendingMinMs: 300,
    // The query cache decides what is still fresh, so loaders always run.
    defaultPreloadStaleTime: 0,
    // A new page starts at the top; going back returns to where the list was.
    scrollRestoration: true,
    // Pages cross-fade. Changing a filter or a month stays on the page.
    defaultViewTransition: { types: ({ pathChanged }) => (pathChanged ? ["page"] : false) },
    ...(history ? { history } : {}),
  });

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
  interface StaticDataRouteOption {
    // The page's name in the browser tab and history. Never a person's name.
    title?: MessageKey;
  }
}
