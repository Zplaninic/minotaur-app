import type { RouteResponse } from "@repo/shared";
import type { Translate } from "../../lib/messages";

// A route's name, or its grade and sector when it has none.
export const routeTitle = (route: Pick<RouteResponse, "name" | "grade" | "sector">, t: Translate): string =>
  route.name ?? t("routes.unnamed", { grade: route.grade, sector: route.sector.name });
