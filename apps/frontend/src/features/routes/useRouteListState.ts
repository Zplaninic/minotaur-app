import { useLocation } from "@tanstack/react-router";
import { useMemo } from "react";
import { z } from "zod";
import { routeListSearch } from "./routeListSearch";

const routeListState = z.object({
  routeListSearch: routeListSearch.catch({}).default({}),
  routeOrder: z.array(z.string()).optional().catch(undefined),
});
export type RouteListState = z.infer<typeof routeListState>;

// The list a route was opened from, as its history entry carries it. Passed on
// by every link between a route's pages, so none of them loses it.
export const useRouteListState = (): RouteListState => {
  const state = useLocation({ select: (location) => location.state });
  return useMemo(
    () => routeListState.parse({ routeListSearch: state.routeListSearch, routeOrder: state.routeOrder }),
    [state.routeListSearch, state.routeOrder],
  );
};
