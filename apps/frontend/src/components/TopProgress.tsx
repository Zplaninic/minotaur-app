import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import styles from "./TopProgress.module.css";

// A thin bar along the top of the window while any request runs, including
// background refetches and saves that have no loader of their own, and while
// the code of the next page loads.
export const TopProgress = () => {
  const opening = useRouterState({ select: (state) => state.status === "pending" });
  const busy = useIsFetching() + useIsMutating() > 0 || opening;
  return busy ? <div className={styles.bar} aria-hidden="true" /> : null;
};
