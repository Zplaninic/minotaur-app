import { z } from "zod";
import {
  isSend,
  listRouteCommentsResponse,
  listRouteLogsResponse,
  listRouteSettersResponse,
  listRoutesResponse,
  routeCommentResponse,
  routeDetailResponse,
  routeLogResponse,
  routeResponse,
  type CreateRouteBody,
  type CreateRouteCommentBody,
  type CreateRouteLogBody,
  type ListRouteSettersQuery,
  type ListRoutesQuery,
  type RouteCommentResponse,
  type RouteDetailResponse,
  type RouteHold,
  type RouteLogResponse,
  type RoutePhotoSize,
  type RouteResponse,
  type UpdateRouteBody,
  type UpdateRouteLogBody,
} from "../types/route.js";
import type { ApiClient } from "./apiClient.js";

export const routeKeys = {
  all: ["routes"] as const,
  lists: () => [...routeKeys.all, "list"] as const,
  list: (query: ListRoutesQuery) => [...routeKeys.lists(), query] as const,
  detail: (routeId: string) => [...routeKeys.all, "detail", routeId] as const,
  logs: (routeId: string) => [...routeKeys.all, "logs", routeId] as const,
  comments: (routeId: string) => [...routeKeys.all, "comments", routeId] as const,
  setters: (query: ListRouteSettersQuery) => [...routeKeys.all, "setters", query] as const,
};

const routePath = (routeId: string): string => `/routes/${encodeURIComponent(routeId)}`;

const listRoutesPath = (query: ListRoutesQuery): string => {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined) {
      params.set(name, String(value));
    }
  }
  const search = params.toString();
  return search === "" ? "/routes" : `/routes?${search}`;
};

export const routeQueries = {
  list: (api: ApiClient, query: ListRoutesQuery) => ({
    queryKey: routeKeys.list(query),
    queryFn: () => api.fetch(listRoutesPath(query), listRoutesResponse),
  }),
  detail: (api: ApiClient, routeId: string) => ({
    queryKey: routeKeys.detail(routeId),
    queryFn: () => api.fetch(routePath(routeId), routeDetailResponse),
  }),
  logs: (api: ApiClient, routeId: string) => ({
    queryKey: routeKeys.logs(routeId),
    queryFn: () => api.fetch(`${routePath(routeId)}/logs`, listRouteLogsResponse),
  }),
  comments: (api: ApiClient, routeId: string) => ({
    queryKey: routeKeys.comments(routeId),
    queryFn: () => api.fetch(`${routePath(routeId)}/comments`, listRouteCommentsResponse),
  }),
  setters: (api: ApiClient, query: ListRouteSettersQuery = {}) => ({
    queryKey: routeKeys.setters(query),
    queryFn: () =>
      api.fetch(
        query.withRoutes ? `/routes/setters?withRoutes=${query.withRoutes}` : "/routes/setters",
        listRouteSettersResponse,
      ),
  }),
};

const sendJson = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const createRoute = (api: ApiClient, body: CreateRouteBody): Promise<RouteResponse> =>
  api.fetch("/routes", routeResponse, sendJson("POST", body));

export const updateRoute = (api: ApiClient, routeId: string, body: UpdateRouteBody): Promise<RouteResponse> =>
  api.fetch(routePath(routeId), routeResponse, sendJson("PUT", body));

export const stripRoute = (api: ApiClient, routeId: string): Promise<RouteResponse> =>
  api.fetch(`${routePath(routeId)}/strip`, routeResponse, { method: "POST" });

export const unstripRoute = (api: ApiClient, routeId: string): Promise<RouteResponse> =>
  api.fetch(`${routePath(routeId)}/unstrip`, routeResponse, { method: "POST" });

export const replaceRouteHolds = (
  api: ApiClient,
  routeId: string,
  holds: readonly RouteHold[],
): Promise<RouteDetailResponse> =>
  api.fetch(`${routePath(routeId)}/holds`, routeDetailResponse, sendJson("PUT", { holds }));

// The photo is a JPEG; the browser sets the multipart Content-Type itself.
export const uploadRoutePhoto = (api: ApiClient, routeId: string, photo: Blob): Promise<RouteDetailResponse> => {
  const form = new FormData();
  form.append("photo", photo, "photo.jpg");
  return api.fetch(`${routePath(routeId)}/photo`, routeDetailResponse, { method: "PUT", body: form });
};

// The photo's address below the API base URL. It changes with each new photo,
// so the browser may cache it for good.
export const routePhotoPath = (routeId: string, version: string, size?: RoutePhotoSize): string =>
  `${routePath(routeId)}/photo?v=${encodeURIComponent(version)}${size ? `&size=${size}` : ""}`;

export const createRouteLog = (api: ApiClient, routeId: string, body: CreateRouteLogBody): Promise<RouteLogResponse> =>
  api.fetch(`${routePath(routeId)}/logs`, routeLogResponse, sendJson("POST", body));

export const updateRouteLog = (
  api: ApiClient,
  routeId: string,
  logId: string,
  body: UpdateRouteLogBody,
): Promise<RouteLogResponse> =>
  api.fetch(`${routePath(routeId)}/logs/${encodeURIComponent(logId)}`, routeLogResponse, sendJson("PUT", body));

// The server answers 204 with no body.
export const deleteRouteLog = (api: ApiClient, routeId: string, logId: string): Promise<undefined> =>
  api.fetch(`${routePath(routeId)}/logs/${encodeURIComponent(logId)}`, z.undefined(), { method: "DELETE" });

export const createRouteComment = (
  api: ApiClient,
  routeId: string,
  body: CreateRouteCommentBody,
): Promise<RouteCommentResponse> =>
  api.fetch(`${routePath(routeId)}/comments`, routeCommentResponse, sendJson("POST", body));

// The server answers 204 with no body.
export const deleteRouteComment = (api: ApiClient, routeId: string, commentId: string): Promise<undefined> =>
  api.fetch(`${routePath(routeId)}/comments/${encodeURIComponent(commentId)}`, z.undefined(), { method: "DELETE" });

// A route's details, its place in the lists, and the logged-in member's best status.
export const keysToInvalidateAfterRouteChange = [routeKeys.all] as const;

// Whether the logged-in member has climbed the route to the top.
export const isRouteSent = (route: Pick<RouteResponse, "myBestStatus">): boolean =>
  route.myBestStatus !== null && isSend(route.myBestStatus);

// The user's vote on a route: the grade and the rating of their newest logs
// that have one, as the route's climbers' grade and rating count them. logs
// come newest first, as the API lists them.
export const myRouteVote = (
  logs: readonly RouteLogResponse[],
  userId: string,
): { grade: RouteLogResponse["grade"]; rating: RouteLogResponse["rating"] } => {
  const mine = logs.filter((log) => log.user.id === userId);
  return {
    grade: mine.find((log) => log.grade !== null)?.grade ?? null,
    rating: mine.find((log) => log.rating !== null)?.rating ?? null,
  };
};

// The user's flash or redpoint of a route, which they edit instead of logging
// the route again; null before they send it.
export const mySend = (logs: readonly RouteLogResponse[], userId: string): RouteLogResponse | null =>
  logs.find((log) => log.user.id === userId && isSend(log.status)) ?? null;

// The day a week before `today`, both YYYY-MM-DD: routes set from then on are new.
export const newRoutesFrom = (today: string): string => {
  const date = new Date(`${today}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 6);
  return date.toISOString().slice(0, 10);
};
