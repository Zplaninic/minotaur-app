import { frenchGrade, myStatusFilter, routeSort } from "@repo/shared";
import { z } from "zod";

// The router reads a hand-typed ?gradeFrom=4 or ?holdColorId=7 as a number.
const text = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (typeof value === "number" ? String(value) : value), schema);

// The routes list's filters and sort, kept in the address so they survive a
// reload and going back. A filter that is off is left out of the address; an
// unreadable value counts as off.
export const routeListSearch = z.object({
  gradeFrom: text(frenchGrade).optional().catch(undefined),
  gradeTo: text(frenchGrade).optional().catch(undefined),
  holdColorId: text(z.string().min(1)).optional().catch(undefined),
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
