import { Link } from "@tanstack/react-router";
import { formatNumber } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import type { RouteListSearch } from "./routeListSearch";
import styles from "./RoutePager.module.css";
import type { RouteNeighbours } from "./useRouteNeighbours";

type RoutePagerProps = { neighbours: RouteNeighbours; listSearch: RouteListSearch };

// ‹ 4 / 23 ›: to the routes beside this one in the list it was opened from.
export const RoutePager = ({ neighbours, listSearch }: RoutePagerProps) => {
  const { t } = useMessages();
  const { position, total, previousId, nextId, order } = neighbours;
  const values = { position: formatNumber(position), total: formatNumber(total) };

  const arrow = (routeId: string | undefined, label: string, sign: string) =>
    routeId === undefined ? (
      <span className={[styles.arrow, styles.off].join(" ")} aria-hidden="true">
        {sign}
      </span>
    ) : (
      <Link
        to="/routes/$routeId"
        params={{ routeId }}
        state={{ routeListSearch: listSearch, routeOrder: order }}
        // One Back leads to the list, not through every route passed.
        replace
        className={styles.arrow}
        aria-label={label}
      >
        <span aria-hidden="true">{sign}</span>
      </Link>
    );

  return (
    <nav className={styles.pager} aria-label={t("route.pager")}>
      {arrow(previousId, t("route.previous"), "‹")}
      <span className={styles.position}>
        <span aria-hidden="true">{t("route.position", values)}</span>
        <span className={styles.visuallyHidden}>{t("route.positionLabel", values)}</span>
      </span>
      {arrow(nextId, t("route.next"), "›")}
    </nav>
  );
};
