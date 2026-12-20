import { toErrorCode } from "@repo/shared/client";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { useAbility } from "../api/auth";
import { routePhotoUrl, useRoute, useStripRoute } from "../api/routes";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Dialog } from "../components/Dialog";
import { LoadingState } from "../components/LoadingState";
import { GradeBadge } from "../features/routes/GradeBadge";
import { HoldColorDot } from "../features/routes/HoldColorDot";
import { HoldEditor } from "../features/routes/HoldEditor";
import { HoldRoleLegend } from "../features/routes/HoldRoleLegend";
import { RouteForm } from "../features/routes/RouteForm";
import { RouteLogForm } from "../features/routes/RouteLogForm";
import { RouteLogList } from "../features/routes/RouteLogList";
import { RoutePhoto } from "../features/routes/RoutePhoto";
import { RoutePhotoUpload } from "../features/routes/RoutePhotoUpload";
import { routeTitle } from "../features/routes/routeTitle";
import { formatCalendarDate, formatDateTime, formatPersonName } from "../lib/format";
import { useMessages } from "../lib/messages";
import styles from "./RoutePage.module.css";

export const RoutePage = () => {
  const { errorMessage, t } = useMessages();
  const { routeId } = useParams({ from: "/app/routes/$routeId" });
  const ability = useAbility();
  const route = useRoute(routeId);
  const stripRoute = useStripRoute(routeId);
  const [editing, setEditing] = useState(false);
  const [markingHolds, setMarkingHolds] = useState(false);
  const [stripping, setStripping] = useState(false);
  const closeEdit = () => setEditing(false);
  const closeStrip = () => {
    setStripping(false);
    stripRoute.reset();
  };

  if (!ability.can("read", "Route")) {
    return <p role="alert">{t("auth.noAccess")}</p>;
  }

  const canSet = ability.can("update", "Route");

  return (
    <div className={styles.page} data-layout="wide">
      <Link to="/routes" className={styles.back}>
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
            {canSet ? (
              <div className={styles.headerActions}>
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  {t("route.edit")}
                </Button>
                {route.data.strippedAt === null ? (
                  <Button variant="secondary" onClick={() => setStripping(true)}>
                    {t("route.strip")}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className={styles.layout}>
            <section className={styles.photoColumn} aria-label={t("route.photo")}>
              {route.data.photo && markingHolds ? (
                <HoldEditor
                  routeId={routeId}
                  src={routePhotoUrl(routeId, route.data.photo.version)}
                  size={route.data.photo}
                  holds={route.data.holds}
                  label={t("route.photoLabel", { title: routeTitle(route.data, t) })}
                  onDone={() => setMarkingHolds(false)}
                />
              ) : null}
              {route.data.photo && !markingHolds ? (
                <>
                  <RoutePhoto
                    src={routePhotoUrl(routeId, route.data.photo.version)}
                    width={route.data.photo.width}
                    height={route.data.photo.height}
                    holds={route.data.holds}
                    label={t("route.photoLabel", { title: routeTitle(route.data, t) })}
                  />
                  {route.data.holds.length > 0 ? <HoldRoleLegend /> : <p>{t("route.noHolds")}</p>}
                </>
              ) : null}
              {route.data.photo ? null : <p className={styles.state}>{t("route.noPhoto")}</p>}
              {canSet && !markingHolds ? (
                <div className={styles.photoActions}>
                  {route.data.photo ? (
                    <Button onClick={() => setMarkingHolds(true)}>{t("route.markHolds")}</Button>
                  ) : null}
                  <RoutePhotoUpload
                    routeId={routeId}
                    hasPhoto={route.data.photo !== null}
                    holdCount={route.data.holds.length}
                    onUploaded={() => setMarkingHolds(true)}
                  />
                </div>
              ) : null}
            </section>

            <div className={styles.infoColumn}>
              <dl className={styles.facts}>
                <div>
                  <dt>{t("route.sector")}</dt>
                  <dd>{route.data.sector.name}</dd>
                </div>
                <div>
                  <dt>{t("route.grade")}</dt>
                  <dd>{route.data.grade}</dd>
                </div>
                <div>
                  <dt>{t("route.holdColor")}</dt>
                  <dd>{route.data.holdColor?.name ?? t("route.noHoldColor")}</dd>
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
                  <RouteLogForm routeId={routeId} />
                </section>
              ) : null}

              <section className={styles.card} aria-labelledby="logs-title">
                <h2 id="logs-title">{t("routeLog.listTitle")}</h2>
                <RouteLogList routeId={routeId} />
              </section>
            </div>
          </div>

          <Dialog open={editing} onClose={closeEdit} title={t("routeForm.editTitle")}>
            <RouteForm route={route.data} onCancel={closeEdit} onSaved={closeEdit} />
          </Dialog>
          <ConfirmDialog
            open={stripping}
            title={t("route.stripTitle")}
            message={t("route.stripMessage")}
            confirmLabel={t("route.stripConfirm")}
            pendingLabel={t("route.stripping")}
            pending={stripRoute.isPending}
            error={stripRoute.error ? errorMessage(toErrorCode(stripRoute.error)) : undefined}
            onCancel={closeStrip}
            onConfirm={() => stripRoute.mutate(undefined, { onSuccess: closeStrip })}
          />
        </>
      ) : null}
    </div>
  );
};
