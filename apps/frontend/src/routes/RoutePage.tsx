import { toErrorCode } from "@repo/shared/client";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { Fragment } from "react";
import { useAbility } from "../api/auth";
import { useListedRoute, usePrefetchRoutes, useRoute } from "../api/routes";
import { Button } from "../components/Button";
import { LoadingState } from "../components/LoadingState";
import { NoAccess } from "../components/NoAccess";
import { RouteCommentForm } from "../features/routes/RouteCommentForm";
import { RouteCommentList } from "../features/routes/RouteCommentList";
import { RouteFacts } from "../features/routes/RouteFacts";
import { RouteLogBar } from "../features/routes/RouteLogBar";
import { RouteLogForm } from "../features/routes/RouteLogForm";
import { RouteLogList } from "../features/routes/RouteLogList";
import { RouteLogStats } from "../features/routes/RouteLogStats";
import { RoutePager } from "../features/routes/RoutePager";
import { RoutePhotoPanel } from "../features/routes/RoutePhotoPanel";
import { RouteSetupProblems } from "../features/routes/RouteSetupProblems";
import { RouteTag } from "../features/routes/RouteTag";
import { routeTitle } from "../features/routes/routeTitle";
import { useArrowKeys } from "../features/routes/useArrowKeys";
import { useRouteListState } from "../features/routes/useRouteListState";
import { useRouteNeighbours } from "../features/routes/useRouteNeighbours";
import { formatCalendarDate, formatDateTime, formatNumber, formatPersonName } from "../lib/format";
import { useMessages } from "../lib/messages";
import { useNarrowScreen } from "../lib/useNarrowScreen";
import styles from "./RoutePage.module.css";

// For the climber at the wall: see the holds, climb, log it. What others say comes after.
export const RoutePage = () => {
  const { errorMessage, t } = useMessages();
  const { routeId } = useParams({ from: "/app/routes/$routeId" });
  const ability = useAbility();
  const route = useRoute(routeId);
  const listed = useListedRoute(routeId);
  // What the list already knows shows at once; the holds and log counts follow.
  const shown = route.data ?? (route.isError ? undefined : listed);
  const detail = route.data;
  const narrow = useNarrowScreen();
  // The list this route was opened from, so "All routes" goes back to it.
  const listState = useRouteListState();
  const listSearch = listState.routeListSearch;
  const navigate = useNavigate();
  const neighbours = useRouteNeighbours(routeId, listState);
  usePrefetchRoutes([neighbours?.nextId, neighbours?.previousId], detail !== undefined);

  const moveTo = (id: string | undefined) =>
    id === undefined
      ? undefined
      : () =>
          void navigate({
            to: "/routes/$routeId",
            params: { routeId: id },
            state: { routeListSearch: listSearch, routeOrder: neighbours?.order },
            replace: true,
          });
  const moves = { previous: moveTo(neighbours?.previousId), next: moveTo(neighbours?.nextId) };
  useArrowKeys(moves);

  if (!ability.can("read", "Route")) {
    return <NoAccess />;
  }

  const canSet = ability.can("update", "Route");
  const canLog = ability.can("create", "RouteLog");
  const title = shown ? routeTitle(shown, t) : "";

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <Link to="/routes" search={listSearch} className={styles.back}>
          {t("route.back")}
        </Link>
        {neighbours ? <RoutePager neighbours={neighbours} listSearch={listSearch} /> : null}
        {canSet && shown ? (
          <Link
            to="/routes/$routeId/edit"
            params={{ routeId }}
            state={listState}
            className={styles.edit}
          >
            {t("route.edit")}
          </Link>
        ) : null}
      </div>

      {route.isPending && !shown ? <LoadingState label={t("route.loading")} variant="card" /> : null}
      {route.isError ? (
        <div className={styles.state} role="alert">
          <p>{errorMessage(toErrorCode(route.error))}</p>
          <div>
            <Button variant="secondary" onClick={() => void route.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        </div>
      ) : null}
      {shown ? (
        // Starts over for each route: no draft, popup or "saved" note of the one before.
        <Fragment key={routeId}>
          <header className={styles.heading}>
            <RouteTag grade={shown.grade} gradeBand={shown.gradeBand} size="lg" />
            <div className={styles.titleBlock}>
              <h1 className={styles.title}>{title}</h1>
              <p className={styles.meta}>
                {t("route.meta", {
                  setter: formatPersonName(shown.setter),
                  date: formatCalendarDate(shown.setOn),
                })}
              </p>
              {shown.strippedAt ? (
                <p className={styles.stripped}>{t("route.strippedOn", { date: formatDateTime(shown.strippedAt) })}</p>
              ) : null}
            </div>
          </header>

          <div className={styles.layout}>
            <section className={styles.photoColumn} aria-label={t("route.photo")}>
              {/* A missing photo is already said below, in place of the photo. */}
              {canSet ? (
                <RouteSetupProblems problems={shown.setupProblems.filter((problem) => problem !== "noPhoto")} />
              ) : null}
              <RoutePhotoPanel route={shown} holds={detail?.holds} title={title} swipe={moves} />
            </section>

            <div className={styles.infoColumn}>
              {canLog && !narrow ? (
                <section className={[styles.card, styles.logCard].join(" ")} aria-labelledby="log-title">
                  <h2 id="log-title">{t("routeLog.title")}</h2>
                  <RouteLogForm route={shown} />
                </section>
              ) : null}

              <RouteFacts route={shown} />

              {/* Comments first: tips help before the climb. */}
              {ability.can("read", "RouteComment") ? (
                <section className={styles.card} aria-labelledby="comments-title">
                  <h2 id="comments-title">{t("routeComment.title")}</h2>
                  <RouteCommentList routeId={routeId} />
                  {ability.can("create", "RouteComment") ? <RouteCommentForm routeId={routeId} /> : null}
                </section>
              ) : null}

              <section className={styles.card} aria-labelledby="logs-title">
                <h2 id="logs-title">{t("routeLog.listTitle", { count: formatNumber(shown.sendCount) })}</h2>
                {detail && shown.sendCount > 0 ? <RouteLogStats counts={detail.logCounts} /> : null}
                <RouteLogList routeId={routeId} />
              </section>
            </div>
          </div>
          {canLog && narrow ? <RouteLogBar route={shown} /> : null}
        </Fragment>
      ) : null}
    </div>
  );
};
