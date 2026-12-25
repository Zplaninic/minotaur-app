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
import { GradeBadge } from "./GradeBadge";
import { HoldColorDot } from "./HoldColorDot";
import { QuickLog } from "./QuickLog";
import styles from "./RouteList.module.css";
import type { RouteListSearch } from "./routeListSearch";
import { routeTitle } from "./routeTitle";

const toQuery = (search: RouteListSearch, today: string): ListRoutesQuery => ({
  ...(search.gradeFrom ? { gradeFrom: search.gradeFrom } : {}),
  ...(search.gradeTo ? { gradeTo: search.gradeTo } : {}),
  ...(search.holdColorId ? { holdColorId: search.holdColorId } : {}),
  ...(search.setterId ? { setterId: search.setterId } : {}),
  ...(search.myStatus ? { myStatus: search.myStatus } : {}),
  ...(search.newOnly ? { setFrom: newRoutesFrom(today) } : {}),
  ...(search.stripped ? { stripped: true } : {}),
  ...(search.sort ? { sort: search.sort } : {}),
});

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
  if (shown.length === 0) {
    return <p className={styles.state}>{t("routes.empty")}</p>;
  }

  return (
    <>
      <p className={styles.count}>{t("routes.count", { count: formatNumber(shown.length) })}</p>
      <ul className={styles.list}>
        {shown.map((route) => (
          <li key={route.id} className={styles.card}>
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
            <div className={styles.body}>
              <div className={styles.titleRow}>
                {route.holdColor ? <HoldColorDot color={route.holdColor} /> : null}
                <Link
                  to="/routes/$routeId"
                  params={{ routeId: route.id }}
                  state={{ routeListSearch: search }}
                  className={styles.title}
                >
                  {routeTitle(route, t)}
                </Link>
                <GradeBadge grade={route.grade} />
              </div>
              <p className={styles.meta}>
                {t("routes.meta", {
                  setter: formatPersonName(route.setter),
                  date: formatCalendarDate(route.setOn),
                })}
              </p>
              {route.sendCount > 0 ? (
                <p className={styles.meta}>{t("routes.sendCount", { count: formatNumber(route.sendCount) })}</p>
              ) : null}
              {route.communityGrade !== null || route.averageRating !== null ? (
                <p className={styles.meta}>
                  {[
                    route.communityGrade === null ? null : t("routes.communityGrade", { grade: route.communityGrade }),
                    route.averageRating === null ? null : t("routes.rating", { rating: formatRating(route.averageRating) }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
              {canSet && route.setupProblems.length > 0 ? (
                <p className={styles.incomplete}>{t("routes.incomplete")}</p>
              ) : null}
              {route.myBestStatus ? (
                <p className={[styles.mine, isRouteSent(route) ? styles.sent : ""].join(" ")}>
                  {t("routes.mine", { status: t(ascentStatusKey(route.myBestStatus)) })}
                </p>
              ) : null}
              {canLog && route.strippedAt === null && !isRouteSent(route) ? (
                <QuickLog route={route} title={routeTitle(route, t)} />
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
};
