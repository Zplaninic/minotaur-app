import type { RouteResponse } from "@repo/shared";
import type { Translate } from "../../lib/messages";

// A route's name, or its band color and grade when it has none.
export const routeTitle = (route: Pick<RouteResponse, "name" | "grade" | "gradeBand">, t: Translate): string => {
  if (route.name !== null) {
    return route.name;
  }
  return route.gradeBand
    ? t("routes.unnamedWithColor", { color: route.gradeBand.name, grade: route.grade })
    : t("routes.unnamed", { grade: route.grade });
};
