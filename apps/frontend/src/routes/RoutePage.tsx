import { toErrorCode } from "@repo/shared/client";
import { Link, useLocation, useParams } from "@tanstack/react-router";
import { useState, type CSSProperties } from "react";
import { useAbility } from "../api/auth";
import { routePhotoUrl, useRoute } from "../api/routes";
import { Button } from "../components/Button";
import { LoadingState } from "../components/LoadingState";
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
  const [fullColor, setFullColor] = useState(false);
  // The list this route was opened from, so "All routes" goes back to it.
  const listSearch = routeListSearch.catch({}).parse(useLocation({ select: (location) => location.state.routeListSearch }) ?? {});

  if (!ability.can("read", "Route")) {
    return <p role="alert">{t("auth.noAccess")}</p>;
  }

  const canSet = ability.can("update", "Route");

  return (
    <div className={styles.page}>
      <Link to="/routes" search={listSearch} className={styles.back}>
        {t("route.back")}
      </Link>

      {route.isPending ? <LoadingState label={t("route.loading")} variant="card" /> : null}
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
      {route.isSuccess ? (
        <>
          <header className={styles.header}>
            <div className={styles.heading}>
              <RouteTag grade={route.data.grade} gradeBand={route.data.gradeBand} size="lg" />
              <div className={styles.titleBlock}>
                <h1 className={styles.title}>{routeTitle(route.data, t)}</h1>
                <p className={styles.meta}>
                  {t("route.meta", {
                    setter: formatPersonName(route.data.setter),
                    date: formatCalendarDate(route.data.setOn),
                  })}
                </p>
                {route.data.strippedAt ? (
                  <p className={styles.stripped}>
                    {t("route.strippedOn", { date: formatDateTime(route.data.strippedAt) })}
                  </p>
                ) : null}
              </div>
            </div>
            <div className={styles.actions}>
              <ShareRouteButton title={routeTitle(route.data, t)} />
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
                <RouteSetupProblems problems={route.data.setupProblems.filter((problem) => problem !== "noPhoto")} />
              ) : null}
              {route.data.photo ? (
                <>
                  {route.data.holds.length > 0 ? (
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
                    style={{ "--photo-ratio": route.data.photo.width / route.data.photo.height } as CSSProperties}
                  >
                    <RoutePhoto
                      src={routePhotoUrl(routeId, route.data.photo.version)}
                      width={route.data.photo.width}
                      height={route.data.photo.height}
                      holds={route.data.holds}
                      fullColor={fullColor}
                      label={t("route.photoLabel", { title: routeTitle(route.data, t) })}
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
                  <dd className={styles.factValue}>{route.data.grade}</dd>
                </div>
                <div className={styles.fact}>
                  <dt>{t("route.communityGrade")}</dt>
                  <dd className={styles.factValue}>{route.data.communityGrade ?? t("route.none")}</dd>
                  <dd className={styles.factNote}>
                    {route.data.gradeVotes > 0
                      ? t("route.votes", { count: formatNumber(route.data.gradeVotes) })
                      : t("route.noVotes")}
                  </dd>
                </div>
                <div className={styles.fact}>
                  <dt>{t("route.averageRating")}</dt>
                  <dd className={styles.factValue}>
                    {route.data.averageRating === null
                      ? t("route.none")
                      : t("route.ratingOutOf", { rating: formatRating(route.data.averageRating) })}
                  </dd>
                  <dd className={styles.factNote}>
                    {route.data.ratingCount > 0
                      ? t("route.ratings", { count: formatNumber(route.data.ratingCount) })
                      : t("route.noRatings")}
                  </dd>
                </div>
                <div className={styles.fact}>
                  <dt>{t("route.sends")}</dt>
                  <dd className={styles.factValue}>{formatNumber(route.data.sendCount)}</dd>
                </div>
              </dl>

              {ability.can("create", "RouteLog") ? (
                <section className={[styles.card, styles.logCard].join(" ")} aria-labelledby="log-title">
                  <h2 id="log-title">{t("routeLog.title")}</h2>
                  <RouteLogForm route={route.data} />
                </section>
              ) : null}

              <section className={styles.card} aria-labelledby="logs-title">
                <h2 id="logs-title">{t("routeLog.listTitle")}</h2>
                <RouteLogStats counts={route.data.logCounts} />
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
