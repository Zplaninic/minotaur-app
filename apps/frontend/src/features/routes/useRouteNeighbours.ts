import { useState } from "react";
import { useRoutes } from "../../api/routes";
import { useToday } from "../../lib/useToday";
import { routeListQuery, shownRoutes } from "./routeListSearch";
import type { RouteListState } from "./useRouteListState";

export type RouteNeighbours = {
  // Counted from 1.
  position: number;
  total: number;
  previousId: string | undefined;
  nextId: string | undefined;
  // The order itself, to pass on to the route moved to.
  order: string[];
};

// The routes before and after this one, in the order of the list it was opened
// from. The order stays as it was then: logging a send may drop the route from
// a filtered list, and "next" must still work. Undefined while the order loads,
// and for a route that is not in it, e.g. a stripped one.
export const useRouteNeighbours = (routeId: string, listState: RouteListState): RouteNeighbours | undefined => {
  const today = useToday();
  const { routeListSearch: search, routeOrder } = listState;
  // Opened from a link or a bookmark: the list is asked for its order once.
  const list = useRoutes(routeListQuery(search, today), { enabled: routeOrder === undefined });
  const [loadedOrder, setLoadedOrder] = useState<string[]>();
  const listOrder = list.data && shownRoutes(search, list.data.items).map((route) => route.id);
  if (routeOrder === undefined && loadedOrder === undefined && listOrder && !list.isFetching) {
    setLoadedOrder(listOrder);
  }

  const order = routeOrder ?? loadedOrder ?? listOrder;
  const index = order?.indexOf(routeId) ?? -1;
  if (!order || index === -1) {
    return undefined;
  }
  return { position: index + 1, total: order.length, previousId: order[index - 1], nextId: order[index + 1], order };
};
