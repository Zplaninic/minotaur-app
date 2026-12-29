import type {
  CreateRouteBody,
  CreateRouteCommentBody,
  CreateRouteLogBody,
  ListRouteSettersQuery,
  ListRoutesQuery,
  ListRoutesResponse,
  RouteDetailResponse,
  RouteHold,
  RoutePhotoSize,
  RouteResponse,
  UpdateRouteLogBody,
} from "@repo/shared";
import {
  createRoute,
  createRouteComment,
  createRouteLog,
  deleteRouteComment,
  deleteRouteLog,
  keysToInvalidateAfterRouteChange,
  replaceRouteHolds,
  routeKeys,
  routePhotoPath,
  routeQueries,
  stripRoute,
  unstripRoute,
  updateRoute,
  updateRouteLog,
  uploadRoutePhoto,
} from "@repo/shared/client";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { env } from "../lib/env";
import { api } from "./client";
import { findCached } from "./findCached";
import { prefetchRoute } from "./prefetch";

export const useRoutes = (query: ListRoutesQuery, { enabled = true }: { enabled?: boolean } = {}) =>
  useQuery({ ...routeQueries.list(api, query), placeholderData: keepPreviousData, enabled });

export const useRoute = (routeId: string) => useQuery(routeQueries.detail(api, routeId));

// The route as the lists already loaded know it: everything but its holds and
// log counts, to show while those load.
export const useListedRoute = (routeId: string): RouteResponse | undefined => {
  const queryClient = useQueryClient();
  return findCached<ListRoutesResponse, RouteResponse>(queryClient, routeKeys.lists(), routeId);
};

export const useRouteLogs = (routeId: string) => useQuery(routeQueries.logs(api, routeId));

export const useRouteComments = (routeId: string) => useQuery(routeQueries.comments(api, routeId));

// Without a query: the whole team, who can set routes.
export const useRouteSetters = (query?: ListRouteSettersQuery) => useQuery(routeQueries.setters(api, query));

// The photo's full address, for an <img> or SVG <image>. The browser sends the
// session cookie with it, as with every API call.
export const routePhotoUrl = (routeId: string, version: string, size?: RoutePhotoSize): string =>
  `${env.VITE_API_URL}${routePhotoPath(routeId, version, size)}`;

// Loads the routes beside the open one ahead, once that one has loaded, so
// moving to them is instant. Of their photos only the small copy, to save data.
export const usePrefetchRoutes = (routeIds: readonly (string | undefined)[], ready: boolean): void => {
  const queryClient = useQueryClient();
  const ids = routeIds.filter((id) => id !== undefined).join(",");
  useEffect(() => {
    if (!ready || ids === "") {
      return;
    }
    for (const id of ids.split(",")) {
      prefetchRoute(queryClient, id);
      const photo = findCached<ListRoutesResponse, RouteResponse>(queryClient, routeKeys.lists(), id)?.photo;
      if (photo) {
        new Image().src = routePhotoUrl(id, photo.version, "small");
      }
    }
  }, [queryClient, ids, ready]);
};

const useRouteChange = <Input, Output>(change: (input: Input) => Promise<Output>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: async () => {
      await Promise.all(keysToInvalidateAfterRouteChange.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
};

// Creates a route, or replaces the details of the route with routeId when one is given.
export const useSaveRoute = (routeId?: string) =>
  useRouteChange((body: CreateRouteBody) =>
    routeId === undefined ? createRoute(api, body) : updateRoute(api, routeId, body),
  );

export const useStripRoute = (routeId: string) => useRouteChange(() => stripRoute(api, routeId));

export const useUnstripRoute = (routeId: string) => useRouteChange(() => unstripRoute(api, routeId));

// These answer with the whole route, so it shows at once; the lists follow.
const useRouteDetailChange = <Input>(routeId: string, change: (input: Input) => Promise<RouteDetailResponse>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (route) => {
      queryClient.setQueryData(routeKeys.detail(routeId), route);
      for (const queryKey of keysToInvalidateAfterRouteChange) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
};

export const useSaveRouteHolds = (routeId: string) =>
  useRouteDetailChange(routeId, (holds: readonly RouteHold[]) => replaceRouteHolds(api, routeId, holds));

export const useUploadRoutePhoto = (routeId: string) =>
  useRouteDetailChange(routeId, (photo: Blob) => uploadRoutePhoto(api, routeId, photo));

export const useLogAscent = (routeId: string) =>
  useRouteChange((body: CreateRouteLogBody) => createRouteLog(api, routeId, body));

export const useUpdateRouteLog = (routeId: string) =>
  useRouteChange(({ logId, body }: { logId: string; body: UpdateRouteLogBody }) => updateRouteLog(api, routeId, logId, body));

export const useDeleteRouteLog = (routeId: string) => useRouteChange((logId: string) => deleteRouteLog(api, routeId, logId));

export const useAddRouteComment = (routeId: string) =>
  useRouteChange((body: CreateRouteCommentBody) => createRouteComment(api, routeId, body));

export const useDeleteRouteComment = (routeId: string) =>
  useRouteChange((commentId: string) => deleteRouteComment(api, routeId, commentId));
