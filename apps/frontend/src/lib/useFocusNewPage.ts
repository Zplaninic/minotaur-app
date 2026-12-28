import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

const pageTitle = () => document.querySelector<HTMLElement>("main h1");

// Opening a page moves the focus to its title, so keyboard and screen reader
// users start there instead of at the top of the menu. A title that comes
// after loading is waited for, unless the person moves on first.
export const useFocusNewPage = (): void => {
  const router = useRouter();

  useEffect(() => {
    let previous: HTMLElement | null = null;
    let observer: MutationObserver | undefined;

    const focusTitle = (): boolean => {
      const title = pageTitle();
      if (!title) {
        return false;
      }
      // The same title stays when only a section of the page changes, as in the settings.
      if (title !== previous) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
      return true;
    };

    const unsubscribeBefore = router.subscribe("onBeforeNavigate", () => {
      previous = pageTitle();
    });
    const unsubscribeRendered = router.subscribe("onRendered", ({ fromLocation, pathChanged }) => {
      if (!fromLocation || !pathChanged) {
        return;
      }
      observer?.disconnect();
      if (focusTitle()) {
        return;
      }
      const focusedBefore = document.activeElement;
      observer = new MutationObserver(() => {
        const moved = document.activeElement !== focusedBefore && document.activeElement !== document.body;
        if (moved || focusTitle()) {
          observer?.disconnect();
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
    return () => {
      unsubscribeBefore();
      unsubscribeRendered();
      observer?.disconnect();
    };
  }, [router]);
};
