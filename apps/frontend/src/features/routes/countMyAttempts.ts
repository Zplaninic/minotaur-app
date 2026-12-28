import type { RouteLogResponse } from "@repo/shared";

// The user's own attempts on a route; nobody else sees them.
export const countMyAttempts = (logs: readonly RouteLogResponse[], userId: string): number =>
  logs.filter((log) => log.user.id === userId && log.status === "attempt").length;
