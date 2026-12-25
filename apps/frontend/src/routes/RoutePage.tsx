import { toErrorCode } from "@repo/shared/client";
import { Link, useLocation, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { useAbility } from "../api/auth";
import { routePhotoUrl, useRoute } from "../api/routes";
import { Button } from "../components/Button";
import { LoadingState } from "../components/LoadingState";
import { GradeBadge } from "../features/routes/GradeBadge";
import { HoldColorDot } from "../features/routes/HoldColorDot";
import { HoldRoleLegend } from "../features/routes/HoldRoleLegend";
import { PhotoViewSwitch } from "../features/routes/PhotoViewSwitch";
import { RouteCommentForm } from "../features/routes/RouteCommentForm";
import { RouteCommentList } from "../features/routes/RouteCommentList";
import { RouteLogForm } from "../features/routes/RouteLogForm";
import { RouteLogList } from "../features/routes/RouteLogList";
import { RouteLogStats } from "../features/routes/RouteLogStats";
import { RoutePhoto } from "../features/routes/RoutePhoto";
import { RouteSetupProblems } from "../features/routes/RouteSetupProblems";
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
          <div className={styles.header}>
            <h1 className={styles.title}>
              {route.data.holdColor ? <HoldColorDot color={route.data.holdColor} /> : null}
              {routeTitle(route.data, t)}
              <GradeBadge grade={route.data.grade} />
            </h1>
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
          </div>

          <div className={styles.layout}>
            <section className={styles.photoColumn} aria-label={t("route.photo")}>
              {/* A missing photo is already said below, in place of the photo. */}
              {canSet ? (
                <RouteSetupProblems problems={route.data.setupProblems.filter((problem) => problem !== "noPhoto")} />
              ) : null}
              {route.data.photo ? (
                <>
                  {route.data.holds.length > 0 ? (
                    <>
                      <PhotoViewSwitch fullColor={fullColor} onChange={setFullColor} />
                      <HoldRoleLegend />
                    </>
                  ) : (
                    <p>{t("route.noHolds")}</p>
                  )}
                  <RoutePhoto
                    src={routePhotoUrl(routeId, route.data.photo.version)}
                    width={route.data.photo.width}
                    height={route.data.photo.height}
                    holds={route.data.holds}
                    fullColor={fullColor}
                    label={t("route.photoLabel", { title: routeTitle(route.data, t) })}
                  />
                </>
              ) : (
                <p className={styles.state}>{t("route.noPhoto")}</p>
              )}
            </section>
            <div className={styles.infoColumn}>
              <dl className={styles.facts}>
                <div>
                  <dt>{t("route.grade")}</dt>
                  <dd>{route.data.grade}</dd>
                </div>
                <div>
                  <dt>{t("route.holdColor")}</dt>
                  <dd>{route.data.holdColor?.name ?? t("route.noHoldColor")}</dd>
                </div>
                <div>
                  <dt>{t("route.communityGrade")}</dt>
                  <dd>
                    {route.data.communityGrade === null
                      ? t("route.noVotes")
                      : t("route.gradeVotes", {
                          grade: route.data.communityGrade,
                          count: formatNumber(route.data.gradeVotes),
                        })}
                  </dd>
                </div>
                <div>
                  <dt>{t("route.averageRating")}</dt>
                  <dd>
                    {route.data.averageRating === null
                      ? t("route.noRatings")
                      : t("route.ratingValue", {
                          rating: formatRating(route.data.averageRating),
                          count: formatNumber(route.data.ratingCount),
                        })}
                  </dd>
                </div>
                <div>
                  <dt>{t("route.setter")}</dt>
                  <dd>{formatPersonName(route.data.setter)}</dd>
                </div>
                <div>
                  <dt>{t("route.setOn")}</dt>
                  <dd>{formatCalendarDate(route.data.setOn)}</dd>
                </div>
                {route.data.strippedAt ? (
                  <div>
                    <dt>{t("route.strippedAt")}</dt>
                    <dd>{formatDateTime(route.data.strippedAt)}</dd>
                  </div>
                ) : null}
              </dl>

              {ability.can("create", "RouteLog") ? (
                <section className={styles.card} aria-labelledby="log-title">
                  <h2 id="log-title">{t("routeLog.title")}</h2>
                  <RouteLogForm route={route.data} />
                </section>
              ) : null}

              <section className={styles.card} aria-labelledby="stats-title">
                <h2 id="stats-title">{t("route.stats")}</h2>
                <RouteLogStats counts={route.data.logCounts} />
              </section>

              <section className={styles.card} aria-labelledby="logs-title">
                <h2 id="logs-title">{t("routeLog.listTitle")}</h2>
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
