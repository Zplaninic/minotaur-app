import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

// Long enough for the first page to load its own data and photos.
const WAIT_MS = 2_000;

const DETAIL_PAGES = [
  { list: "/routes", id: "/app/routes/$routeId" },
  { list: "/members", id: "/app/members/$memberId" },
  { list: "/groups", id: "/app/groups/$groupId" },
  { list: "/groups", id: "/app/groups/$groupId/attendance" },
] as const;

const savesData = (): boolean =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

// Once the app is open and idle, loads the pages the menu leads to, one after
// the other, so each opens at once. Skipped when the browser is set to save data.
export const useWarmUp = (paths: readonly string[]): void => {
  const router = useRouter();
  const key = paths.join(" ");

  useEffect(() => {
    if (key === "" || !router.options.context.queryClient || savesData()) {
      return undefined;
    }
    let stopped = false;
    const timer = window.setTimeout(async () => {
      // The pages behind the lists: only their code, as their data needs an id.
      await Promise.all(
        DETAIL_PAGES.filter(({ list }) => key.split(" ").includes(list)).map(({ id }) =>
          router.loadRouteChunk(router.routesById[id])?.catch(() => undefined),
        ),
      );
      for (const to of key.split(" ")) {
        if (stopped) {
          return;
        }
        await router.preloadRoute({ to }).catch(() => undefined);
      }
    }, WAIT_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [router, key]);
};
