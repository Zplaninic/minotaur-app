import {
  frenchGrade,
  myStatusFilter,
  routeSort,
  type ListRouteSettersQuery,
  type ListRoutesQuery,
} from "@repo/shared";
import { newRoutesFrom } from "@repo/shared/client";
import { z } from "zod";

// The router reads a hand-typed ?gradeFrom=4 or ?setterId=7 as a number.
const text = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (typeof value === "number" ? String(value) : value), schema);

// The routes list's filters and sort, kept in the address so they survive a
// reload and going back. A filter that is off is left out of the address; an
// unreadable value counts as off.
export const routeListSearch = z.object({
  gradeFrom: text(frenchGrade).optional().catch(undefined),
  gradeTo: text(frenchGrade).optional().catch(undefined),
  setterId: text(z.string().min(1)).optional().catch(undefined),
  myStatus: myStatusFilter.optional().catch(undefined),
  newOnly: z.literal(true).optional().catch(undefined),
  hideSent: z.literal(true).optional().catch(undefined),
  stripped: z.literal(true).optional().catch(undefined),
  sort: routeSort.optional().catch(undefined),
});
export type RouteListSearch = z.infer<typeof routeListSearch>;

// The list a route was opened from travels in the history entry, so the
// route's "All routes" link can go back to it.
declare module "@tanstack/react-router" {
  interface HistoryState {
    routeListSearch?: RouteListSearch;
  }
}

// The list request behind the address.
export const routeListQuery = (search: RouteListSearch, today: string): ListRoutesQuery => ({
  ...(search.gradeFrom ? { gradeFrom: search.gradeFrom } : {}),
  ...(search.gradeTo ? { gradeTo: search.gradeTo } : {}),
  ...(search.setterId ? { setterId: search.setterId } : {}),
  ...(search.myStatus ? { myStatus: search.myStatus } : {}),
  ...(search.newOnly ? { setFrom: newRoutesFrom(today) } : {}),
  ...(search.stripped ? { stripped: true } : {}),
  ...(search.sort ? { sort: search.sort } : {}),
});

// The setters offered as a filter: those with a route in the list shown.
export const routeSettersQuery = (search: RouteListSearch): ListRouteSettersQuery => ({
  withRoutes: search.stripped ? "stripped" : "onWall",
});
