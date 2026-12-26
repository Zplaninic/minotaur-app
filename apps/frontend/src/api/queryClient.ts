import { authKeys, shouldRetryQuery, toErrorCode } from "@repo/shared/client";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

// Data this fresh is shown without asking the server again, so a page
// prefetched a moment ago does not load twice.
const FRESH_MS = 30_000;
// Pages visited earlier open at once from memory, and refresh in the background.
const KEEP_MS = 30 * 60_000;

export const createAppQueryClient = (): QueryClient => {
  // Any request answered with 401 means the session has ended: mark the member
  // as logged out, and the layout sends them to the login page.
  const onError = (error: unknown) => {
    if (toErrorCode(error) === "UNAUTHORIZED") {
      queryClient.setQueryData(authKeys.me(), null);
    }
  };

  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({
      onError,
      // A change can show on any page, e.g. in the activity log. Each mutation
      // refetches what it knows it changed; everything else is refetched when
      // its page opens next, however fresh it is. The login itself stays.
      onSuccess: () => {
        void queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[0] !== authKeys.me()[0],
          refetchType: "none",
        });
      },
    }),
    defaultOptions: { queries: { retry: shouldRetryQuery, staleTime: FRESH_MS, gcTime: KEEP_MS } },
  });
  return queryClient;
};
