import type { QueryClient, QueryKey } from "@tanstack/react-query";

// One item, by id, from the lists already in the cache; the newest list wins.
export const findCached = <List extends { items: Item[] }, Item extends { id: string }>(
  queryClient: QueryClient,
  listsKey: QueryKey,
  id: string,
): Item | undefined =>
  queryClient
    .getQueryCache()
    .findAll({ queryKey: listsKey })
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
    .flatMap((query) => (query.state.data as List | undefined)?.items ?? [])
    .find((item) => item.id === id);
