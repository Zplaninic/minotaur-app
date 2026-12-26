import type {
  CreateRouteBody,
  CreateRouteCommentBody,
  CreateRouteLogBody,
  ListRouteSettersQuery,
  ListRoutesQuery,
  RouteHold,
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
  routePhotoPath,
  routeQueries,
  stripRoute,
  unstripRoute,
  updateRoute,
  updateRouteLog,
  uploadRoutePhoto,
} from "@repo/shared/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { env } from "../lib/env";
import { api } from "./client";

export const useRoutes = (query: ListRoutesQuery) => useQuery(routeQueries.list(api, query));

export const useRoute = (routeId: string) => useQuery(routeQueries.detail(api, routeId));

export const useRouteLogs = (routeId: string) => useQuery(routeQueries.logs(api, routeId));

export const useRouteComments = (routeId: string) => useQuery(routeQueries.comments(api, routeId));

// Without a query: the whole team, who can set routes.
export const useRouteSetters = (query?: ListRouteSettersQuery) => useQuery(routeQueries.setters(api, query));

// The photo's full address, for an <img> or SVG <image>. The browser sends the
// session cookie with it, as with every API call.
export const routePhotoUrl = (routeId: string, version: string): string =>
  `${env.VITE_API_URL}${routePhotoPath(routeId, version)}`;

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

export const useSaveRouteHolds = (routeId: string) =>
  useRouteChange((holds: readonly RouteHold[]) => replaceRouteHolds(api, routeId, holds));

export const useUploadRoutePhoto = (routeId: string) =>
  useRouteChange((photo: Blob) => uploadRoutePhoto(api, routeId, photo));

export const useLogAscent = (routeId: string) =>
  useRouteChange((body: CreateRouteLogBody) => createRouteLog(api, routeId, body));

export const useUpdateRouteLog = (routeId: string) =>
  useRouteChange(({ logId, body }: { logId: string; body: UpdateRouteLogBody }) => updateRouteLog(api, routeId, logId, body));

export const useDeleteRouteLog = (routeId: string) => useRouteChange((logId: string) => deleteRouteLog(api, routeId, logId));

export const useAddRouteComment = (routeId: string) =>
  useRouteChange((body: CreateRouteCommentBody) => createRouteComment(api, routeId, body));

export const useDeleteRouteComment = (routeId: string) =>
  useRouteChange((commentId: string) => deleteRouteComment(api, routeId, commentId));
