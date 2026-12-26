import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
  type RouterHistory,
} from "@tanstack/react-router";
import { month } from "@repo/shared";
import { routeListSearch } from "../features/routes/routeListSearch";
import { z } from "zod";
import { AccountPage } from "./AccountPage";
import { ActivityPage } from "./ActivityPage";
import { AppLayout } from "./AppLayout";
import { AttendancePage } from "./AttendancePage";
import { EnrollmentsPage } from "./EnrollmentsPage";
import { GroupPage } from "./GroupPage";
import { GroupsPage } from "./GroupsPage";
import { HomePage } from "./HomePage";
import { LoginPage } from "./LoginPage";
import { MemberPage } from "./MemberPage";
import { MembersPage } from "./MembersPage";
import { NotFoundPage } from "./NotFoundPage";
import { RouteEditPage } from "./RouteEditPage";
import { RoutePage } from "./RoutePage";
import { RoutesPage } from "./RoutesPage";
import { SettingsPage } from "./SettingsPage";
import { SettingsClimbersPage } from "./SettingsClimbersPage";
import { SettingsGradeColorsPage } from "./SettingsGradeColorsPage";
import { SettingsSignupPage } from "./SettingsSignupPage";
import { SettingsTeamPage } from "./SettingsTeamPage";
import { SignupPage } from "./SignupPage";
import { SubscriptionsPage } from "./SubscriptionsPage";

const rootRoute = createRootRoute({
  component: Outlet,
  notFoundComponent: NotFoundPage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  validateSearch: z.object({ redirect: z.string().optional() }),
  component: LoginPage,
});

// A climber's own account, from the gym's signup link: /signup?code=...
const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/signup",
  validateSearch: z.object({ code: z.string().optional().catch(undefined) }),
  component: SignupPage,
});

// Pathless layout: every page below needs a login.
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "app",
  component: AppLayout,
});

const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/",
  component: HomePage,
});

const membersRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/members",
  component: MembersPage,
});

const memberRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/members/$memberId",
  component: MemberPage,
});

const groupsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/groups",
  component: GroupsPage,
});

const groupRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/groups/$groupId",
  component: GroupPage,
});

// Climbing routes and boulders on the gym's walls.
const climbingRoutesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/routes",
  validateSearch: routeListSearch,
  component: RoutesPage,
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
  component: RoutePage,
});

const climbingRouteEditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/routes/$routeId/edit",
  component: RouteEditPage,
});

const subscriptionsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/subscriptions",
  component: SubscriptionsPage,
});

const enrollmentsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/enrollments",
  component: EnrollmentsPage,
});

// A missing or malformed month means the current one.
const attendanceRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/groups/$groupId/attendance",
  validateSearch: z.object({ month: month.optional().catch(undefined) }),
  component: AttendancePage,
});

// The logged-in user's own account, for every role.
const accountRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/account",
  component: AccountPage,
});

// Admin settings, one child route per section.
const settingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/settings",
  component: SettingsPage,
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
  component: SettingsTeamPage,
});

const settingsClimbersRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "climbers",
  component: SettingsClimbersPage,
});

const settingsActivityRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "activity",
  component: ActivityPage,
});

const settingsSignupRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "signup",
  component: SettingsSignupPage,
});

const settingsGradeColorsRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: "grade-colors",
  component: SettingsGradeColorsPage,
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
    settingsRoute.addChildren([settingsIndexRoute, settingsTeamRoute, settingsClimbersRoute, settingsSignupRoute, settingsGradeColorsRoute, settingsActivityRoute]),
  ]),
]);

export const createAppRouter = (history?: RouterHistory) =>
  createRouter({ routeTree, ...(history ? { history } : {}) });

export const router = createAppRouter();

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
