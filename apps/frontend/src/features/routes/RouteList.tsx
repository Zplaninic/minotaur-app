import type { ListRoutesQuery } from "@repo/shared";
import { isRouteSent, newRoutesFrom, toErrorCode } from "@repo/shared/client";
import { Link } from "@tanstack/react-router";
import { useAbility } from "../../api/auth";
import { routePhotoUrl, useRoutes } from "../../api/routes";
import { Button } from "../../components/Button";
import { LoadingState } from "../../components/LoadingState";
import { formatCalendarDate, formatNumber, formatPersonName, formatRating } from "../../lib/format";
import { ascentStatusKey, useMessages } from "../../lib/messages";
import { useToday } from "../../lib/useToday";
import { QuickLog } from "./QuickLog";
import { RouteTag } from "./RouteTag";
import styles from "./RouteList.module.css";
import type { RouteListSearch } from "./routeListSearch";
import { routeTitle } from "./routeTitle";

const toQuery = (search: RouteListSearch, today: string): ListRoutesQuery => ({
  ...(search.gradeFrom ? { gradeFrom: search.gradeFrom } : {}),
  ...(search.gradeTo ? { gradeTo: search.gradeTo } : {}),
  ...(search.setterId ? { setterId: search.setterId } : {}),
  ...(search.myStatus ? { myStatus: search.myStatus } : {}),
  ...(search.newOnly ? { setFrom: newRoutesFrom(today) } : {}),
  ...(search.stripped ? { stripped: true } : {}),
  ...(search.sort ? { sort: search.sort } : {}),
});

const hasFilters = (search: RouteListSearch): boolean =>
  [search.gradeFrom, search.gradeTo, search.setterId, search.myStatus, search.newOnly, search.hideSent].some(
    (value) => value !== undefined,
  );

export const RouteList = ({ search }: { search: RouteListSearch }) => {
  const { errorMessage, t } = useMessages();
  const today = useToday();
  const routes = useRoutes(toQuery(search, today));
  const ability = useAbility();
  const canSet = ability.can("update", "Route");
  const canLog = ability.can("create", "RouteLog");

  if (routes.isPending) {
    return <LoadingState label={t("routes.loading")} variant="card" />;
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
    <>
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
    </>
  );
};
