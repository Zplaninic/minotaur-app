import type { RouteResponse } from "@repo/shared";
import type { Translate } from "../../lib/messages";

// A route's name, or its hold color and grade when it has none.
export const routeTitle = (route: Pick<RouteResponse, "name" | "grade" | "holdColor">, t: Translate): string => {
  if (route.name !== null) {
    return route.name;
  }
  return route.holdColor
    ? t("routes.unnamedWithColor", { color: route.holdColor.name, grade: route.grade })
    : t("routes.unnamed", { grade: route.grade });
};
