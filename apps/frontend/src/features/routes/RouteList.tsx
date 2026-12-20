import type { ListRoutesQuery } from "@repo/shared";
import { isRouteSent, newRoutesFrom, toErrorCode } from "@repo/shared/client";
import { Link } from "@tanstack/react-router";
import { routePhotoUrl, useRoutes } from "../../api/routes";
import { Button } from "../../components/Button";
import { LoadingState } from "../../components/LoadingState";
import { formatCalendarDate, formatPersonName } from "../../lib/format";
import { ascentStatusKey, useMessages } from "../../lib/messages";
import { useToday } from "../../lib/useToday";
import { GradeBadge } from "./GradeBadge";
import { HoldColorDot } from "./HoldColorDot";
import type { RouteFilterState } from "./RouteFilters";
import styles from "./RouteList.module.css";
import { routeTitle } from "./routeTitle";

const toQuery = (filters: RouteFilterState, today: string): ListRoutesQuery => ({
  ...(filters.sectorId ? { sectorId: filters.sectorId } : {}),
  ...(filters.gradeFrom ? { gradeFrom: filters.gradeFrom } : {}),
  ...(filters.gradeTo ? { gradeTo: filters.gradeTo } : {}),
  ...(filters.holdColorId ? { holdColorId: filters.holdColorId } : {}),
  ...(filters.newOnly ? { setFrom: newRoutesFrom(today) } : {}),
  ...(filters.stripped ? { stripped: true } : {}),
});

export const RouteList = ({ filters }: { filters: RouteFilterState }) => {
  const { errorMessage, t } = useMessages();
  const today = useToday();
  const routes = useRoutes(toQuery(filters, today));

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

  const shown = filters.hideSent ? routes.data.items.filter((route) => !isRouteSent(route)) : routes.data.items;
  if (shown.length === 0) {
    return <p className={styles.state}>{t("routes.empty")}</p>;
  }

  return (
    <>
      <p className={styles.count}>{t("routes.count", { count: shown.length })}</p>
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
                <Link to="/routes/$routeId" params={{ routeId: route.id }} className={styles.title}>
                  {routeTitle(route, t)}
                </Link>
                <GradeBadge grade={route.grade} />
              </div>
              <p className={styles.meta}>
                {t("routes.meta", {
                  sector: route.sector.name,
                  setter: formatPersonName(route.setter),
                  date: formatCalendarDate(route.setOn),
                })}
              </p>
              {route.myBestStatus ? (
                <p className={[styles.mine, isRouteSent(route) ? styles.sent : ""].join(" ")}>
                  {t("routes.mine", { status: t(ascentStatusKey(route.myBestStatus)) })}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
};
