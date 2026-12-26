import { isRouteSent, toErrorCode } from "@repo/shared/client";
import { Link } from "@tanstack/react-router";
import { useAbility } from "../../api/auth";
import { routePhotoUrl, useRoutes } from "../../api/routes";
import { Button } from "../../components/Button";
import { formatCalendarDate, formatNumber, formatPersonName, formatRating } from "../../lib/format";
import { ascentStatusKey, useMessages } from "../../lib/messages";
import { useToday } from "../../lib/useToday";
import { QuickLog } from "./QuickLog";
import { RouteTag } from "./RouteTag";
import { RouteListSkeleton } from "./RouteListSkeleton";
import styles from "./RouteList.module.css";
import { routeListQuery, type RouteListSearch } from "./routeListSearch";
import { routeTitle } from "./routeTitle";

const hasFilters = (search: RouteListSearch): boolean =>
  [search.gradeFrom, search.gradeTo, search.setterId, search.myStatus, search.newOnly, search.hideSent].some(
    (value) => value !== undefined,
  );

export const RouteList = ({ search }: { search: RouteListSearch }) => {
  const { errorMessage, t } = useMessages();
  const today = useToday();
  const routes = useRoutes(routeListQuery(search, today));
  const ability = useAbility();
  const canSet = ability.can("update", "Route");
  const canLog = ability.can("create", "RouteLog");

  if (routes.isPending) {
    return <RouteListSkeleton label={t("routes.loading")} />;
  }
  if (routes.isError) {
    return (
      <div className={styles.state} role="alert">
        <p>{errorMessage(toErrorCode(routes.error))}</p>
        <div>
          <Button variant="secondary" onClick={() => void routes.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      </div>
    );
  }

  const shown = search.hideSent ? routes.data.items.filter((route) => !isRouteSent(route)) : routes.data.items;
  if (shown.length === 0 && !hasFilters(search)) {
    return (
      <div className={styles.state}>
        <p>{t(search.stripped ? "routes.noneStripped" : "routes.noneOnWall")}</p>
      </div>
    );
  }
  if (shown.length === 0) {
    return (
      <div className={styles.state}>
        <p>{t("routes.empty")}</p>
        <Link to="/routes" search={search.stripped ? { stripped: true } : {}} className={styles.clearAll}>
          {t("routes.clearAll")}
        </Link>
      </div>
    );
  }

  return (
    // While other filters load, the routes shown before stay, dimmed.
    <div
      className={[styles.results, routes.isPlaceholderData ? styles.stale : ""].filter(Boolean).join(" ")}
      aria-busy={routes.isPlaceholderData || undefined}
    >
      <p className={styles.count}>{t("routes.count", { count: formatNumber(shown.length) })}</p>
      <ul className={styles.list}>
        {shown.map((route) => {
          const title = routeTitle(route, t);
          const sent = isRouteSent(route);
          return (
            <li key={route.id} className={styles.card}>
              <div className={styles.media}>
                {route.photo ? (
                  <img
                    className={styles.thumb}
                    src={routePhotoUrl(route.id, route.photo.version)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    width={route.photo.width}
                    height={route.photo.height}
                  />
                ) : (
                  <div className={styles.noPhoto}>{t("routes.noPhoto")}</div>
                )}
              </div>
              <div className={styles.body}>
                <div className={styles.titleRow}>
                  <span className={styles.tag}>
                    <RouteTag grade={route.grade} gradeBand={route.gradeBand} />
                  </span>
                  <Link
                    to="/routes/$routeId"
                    params={{ routeId: route.id }}
                    state={{ routeListSearch: search }}
                    className={styles.title}
                  >
                    {title}
                  </Link>
                </div>
                <p className={styles.meta}>
                  {t("routes.meta", { setter: formatPersonName(route.setter), date: formatCalendarDate(route.setOn) })}
                </p>
                <ul className={styles.stats}>
                  {route.myBestStatus ? (
                    <li className={[styles.mine, sent ? styles.sent : ""].join(" ")}>
                      {t("routes.mine", { status: t(ascentStatusKey(route.myBestStatus)) })}
                    </li>
                  ) : null}
                  {canSet && route.setupProblems.length > 0 ? (
                    <li className={styles.incomplete}>{t("routes.incomplete")}</li>
                  ) : null}
                  {route.sendCount > 0 ? (
                    <li>{t("routes.sendCount", { count: formatNumber(route.sendCount) })}</li>
                  ) : null}
                  {route.averageRating !== null ? (
                    <li>{t("routes.rating", { rating: formatRating(route.averageRating) })}</li>
                  ) : null}
                  {route.communityGrade !== null ? (
                    <li>{t("routes.communityGrade", { grade: route.communityGrade })}</li>
                  ) : null}
                </ul>
              </div>
              {canLog && route.strippedAt === null && !sent ? <QuickLog route={route} title={title} /> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
