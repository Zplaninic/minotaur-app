import { toErrorCode } from "@repo/shared/client";
import { Link, useLocation, useParams } from "@tanstack/react-router";
import { useState, type CSSProperties } from "react";
import { useAbility } from "../api/auth";
import { routePhotoUrl, useListedRoute, useRoute } from "../api/routes";
import { Button } from "../components/Button";
import { LoadingState } from "../components/LoadingState";
import { NoAccess } from "../components/NoAccess";
import { HoldRoleLegend } from "../features/routes/HoldRoleLegend";
import { PhotoViewSwitch } from "../features/routes/PhotoViewSwitch";
import { RouteCommentForm } from "../features/routes/RouteCommentForm";
import { RouteCommentList } from "../features/routes/RouteCommentList";
import { RouteLogForm } from "../features/routes/RouteLogForm";
import { RouteLogList } from "../features/routes/RouteLogList";
import { RouteLogStats } from "../features/routes/RouteLogStats";
import { RoutePhoto } from "../features/routes/RoutePhoto";
import { RouteSetupProblems } from "../features/routes/RouteSetupProblems";
import { RouteTag } from "../features/routes/RouteTag";
import { routeListSearch } from "../features/routes/routeListSearch";
import { routeTitle } from "../features/routes/routeTitle";
import { ShareRouteButton } from "../features/routes/ShareRouteButton";
import { formatCalendarDate, formatDateTime, formatNumber, formatPersonName, formatRating } from "../lib/format";
import { useMessages } from "../lib/messages";
import styles from "./RoutePage.module.css";

export const RoutePage = () => {
  const { errorMessage, t } = useMessages();
  const { routeId } = useParams({ from: "/app/routes/$routeId" });
  const ability = useAbility();
  const route = useRoute(routeId);
  const listed = useListedRoute(routeId);
  // What the list already knows shows at once; the holds and log counts follow.
  const shown = route.data ?? (route.isError ? undefined : listed);
  const detail = route.data;
  const [fullColor, setFullColor] = useState(false);
  // The list this route was opened from, so "All routes" goes back to it.
  const listSearch = routeListSearch.catch({}).parse(useLocation({ select: (location) => location.state.routeListSearch }) ?? {});

  if (!ability.can("read", "Route")) {
    return <NoAccess />;
  }

  const canSet = ability.can("update", "Route");

  return (
    <div className={styles.page}>
      <Link to="/routes" search={listSearch} className={styles.back}>
        {t("route.back")}
      </Link>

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
        <>
          <header className={styles.header}>
            <div className={styles.heading}>
              <RouteTag grade={shown.grade} gradeBand={shown.gradeBand} size="lg" />
              <div className={styles.titleBlock}>
                <h1 className={styles.title}>{routeTitle(shown, t)}</h1>
                <p className={styles.meta}>
                  {t("route.meta", {
                    setter: formatPersonName(shown.setter),
                    date: formatCalendarDate(shown.setOn),
                  })}
                </p>
                {shown.strippedAt ? (
                  <p className={styles.stripped}>
                    {t("route.strippedOn", { date: formatDateTime(shown.strippedAt) })}
                  </p>
                ) : null}
              </div>
            </div>
            <div className={styles.actions}>
              <ShareRouteButton title={routeTitle(shown, t)} />
              {canSet ? (
                <Link
                  to="/routes/$routeId/edit"
                  params={{ routeId }}
                  state={{ routeListSearch: listSearch }}
                  className={styles.edit}
                >
                  {t("route.edit")}
                </Link>
              ) : null}
            </div>
          </header>

          <div className={styles.layout}>
            <section className={styles.photoColumn} aria-label={t("route.photo")}>
              {/* A missing photo is already said below, in place of the photo. */}
              {canSet ? (
                <RouteSetupProblems problems={shown.setupProblems.filter((problem) => problem !== "noPhoto")} />
              ) : null}
              {shown.photo ? (
                <>
                  {shown.holdCount > 0 ? (
                    <div className={styles.photoTools}>
                      <PhotoViewSwitch fullColor={fullColor} onChange={setFullColor} />
                      <HoldRoleLegend />
                    </div>
                  ) : (
                    <p>{t("route.noHolds")}</p>
                  )}
                  <div
                    className={styles.photoFrame}
                    // Lets the photo shrink to fit the screen's height while it stays in view.
                    style={{ "--photo-ratio": shown.photo.width / shown.photo.height } as CSSProperties}
                  >
                    <RoutePhoto
                      src={routePhotoUrl(routeId, shown.photo.version)}
                      width={shown.photo.width}
                      height={shown.photo.height}
                      holds={detail?.holds ?? []}
                      fullColor={fullColor}
                      label={t("route.photoLabel", { title: routeTitle(shown, t) })}
                    />
                  </div>
                </>
              ) : (
                <p className={styles.state}>{t("route.noPhoto")}</p>
              )}
            </section>

            <div className={styles.infoColumn}>
              <dl className={styles.facts}>
                <div className={styles.fact}>
                  <dt>{t("route.grade")}</dt>
                  <dd className={styles.factValue}>{shown.grade}</dd>
                </div>
                <div className={styles.fact}>
                  <dt>{t("route.communityGrade")}</dt>
                  <dd className={styles.factValue}>{shown.communityGrade ?? t("route.none")}</dd>
                  <dd className={styles.factNote}>
                    {shown.gradeVotes > 0
                      ? t("route.votes", { count: formatNumber(shown.gradeVotes) })
                      : t("route.noVotes")}
                  </dd>
                </div>
                <div className={styles.fact}>
                  <dt>{t("route.averageRating")}</dt>
                  <dd className={styles.factValue}>
                    {shown.averageRating === null
                      ? t("route.none")
                      : t("route.ratingOutOf", { rating: formatRating(shown.averageRating) })}
                  </dd>
                  <dd className={styles.factNote}>
                    {shown.ratingCount > 0
                      ? t("route.ratings", { count: formatNumber(shown.ratingCount) })
                      : t("route.noRatings")}
                  </dd>
                </div>
                <div className={styles.fact}>
                  <dt>{t("route.sends")}</dt>
                  <dd className={styles.factValue}>{formatNumber(shown.sendCount)}</dd>
                </div>
              </dl>

              {ability.can("create", "RouteLog") ? (
                <section className={[styles.card, styles.logCard].join(" ")} aria-labelledby="log-title">
                  <h2 id="log-title">{t("routeLog.title")}</h2>
                  <RouteLogForm route={shown} />
                </section>
              ) : null}

              <section className={styles.card} aria-labelledby="logs-title">
                <h2 id="logs-title">{t("routeLog.listTitle")}</h2>
                {detail ? <RouteLogStats counts={detail.logCounts} /> : null}
                <RouteLogList routeId={routeId} />
              </section>

              {ability.can("read", "RouteComment") ? (
                <section className={styles.card} aria-labelledby="comments-title">
                  <h2 id="comments-title">{t("routeComment.title")}</h2>
                  {ability.can("create", "RouteComment") ? <RouteCommentForm routeId={routeId} /> : null}
                  <RouteCommentList routeId={routeId} />
                </section>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
