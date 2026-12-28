import { climbDateBounds, type RouteResponse } from "@repo/shared";
import { toIsoDate } from "@repo/shared/client";

// The days a climb of the route can be logged for, and the one to start from:
// today, or the last possible day once the route is stripped.
export const climbDays = (
  route: Pick<RouteResponse, "setOn" | "strippedAt">,
  today: string,
): { min: string; max: string; initial: string } => {
  const bounds = climbDateBounds(
    { setOn: route.setOn, strippedOn: route.strippedAt ? toIsoDate(new Date(route.strippedAt)) : null },
    today,
  );
  return { ...bounds, initial: today > bounds.max ? bounds.max : today };
};
