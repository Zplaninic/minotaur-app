import { toErrorCode } from "@repo/shared/client";
import { Link, useLocation, useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { useAbility } from "../api/auth";
import { routePhotoUrl, useRoute, useStripRoute, useUnstripRoute } from "../api/routes";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { LoadingState } from "../components/LoadingState";
import { HoldEditor } from "../features/routes/HoldEditor";
import { RouteForm } from "../features/routes/RouteForm";
import { RoutePhotoUpload } from "../features/routes/RoutePhotoUpload";
import { routeListSearch } from "../features/routes/routeListSearch";
import { routeTitle } from "../features/routes/routeTitle";
import { useMessages } from "../lib/messages";
import styles from "./RouteEditPage.module.css";

// Everything a setter changes on a route: its details, photo and holds, and
// stripping it. Saving the details or finishing the holds goes back to the route.
export const RouteEditPage = () => {
  const { errorMessage, t } = useMessages();
  const { routeId } = useParams({ from: "/app/routes/$routeId/edit" });
  const navigate = useNavigate();
  const ability = useAbility();
  const route = useRoute(routeId);
  const stripRoute = useStripRoute(routeId);
  const unstripRoute = useUnstripRoute(routeId);
  const [stripping, setStripping] = useState(false);
  // Passed on, so the route's "All routes" link still goes back to the list it came from.
  const listSearch = routeListSearch.catch({}).parse(useLocation({ select: (location) => location.state.routeListSearch }) ?? {});
  const backToRoute = () =>
    void navigate({ to: "/routes/$routeId", params: { routeId }, state: { routeListSearch: listSearch }, replace: true });
  const closeStrip = () => {
    setStripping(false);
    stripRoute.reset();
  };

  if (!ability.can("update", "Route")) {
    return <p role="alert">{t("auth.noAccess")}</p>;
  }

  return (
    <div className={styles.page}>
      <Link
        to="/routes/$routeId"
        params={{ routeId }}
        state={{ routeListSearch: listSearch }}
        replace
        className={styles.back}
      >
        {t("routeEdit.back")}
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
            <h1 className={styles.title}>{t("routeEdit.title", { title: routeTitle(route.data, t) })}</h1>
            {route.data.strippedAt === null ? (
              <Button variant="secondary" onClick={() => setStripping(true)}>
                {t("route.strip")}
              </Button>
            ) : (
              <Button variant="secondary" pending={unstripRoute.isPending} onClick={() => unstripRoute.mutate()}>
                {t("route.unstrip")}
              </Button>
            )}
          </div>
          {unstripRoute.error ? <p role="alert">{errorMessage(toErrorCode(unstripRoute.error))}</p> : null}

          <div className={styles.layout}>
            <section className={styles.photoColumn} aria-labelledby="photo-title">
              <div className={styles.sectionHeader}>
                <h2 id="photo-title">{t("routeEdit.photo")}</h2>
                <RoutePhotoUpload
                  routeId={routeId}
                  hasPhoto={route.data.photo !== null}
                  holdCount={route.data.holds.length}
                  onUploaded={() => undefined}
                />
              </div>
              {route.data.photo ? (
                <HoldEditor
                  // A new photo starts the editor over with no holds.
                  key={route.data.photo.version}
                  routeId={routeId}
                  src={routePhotoUrl(routeId, route.data.photo.version)}
                  size={route.data.photo}
                  holds={route.data.holds}
                  label={t("route.photoLabel", { title: routeTitle(route.data, t) })}
                  onDone={backToRoute}
                />
              ) : (
                <p className={styles.state}>{t("routeEdit.noPhoto")}</p>
              )}
            </section>

            <section className={styles.card} aria-labelledby="details-title">
              <h2 id="details-title">{t("routeEdit.details")}</h2>
              <RouteForm route={route.data} onCancel={backToRoute} onSaved={backToRoute} />
            </section>
          </div>

          <ConfirmDialog
            open={stripping}
            title={t("route.stripTitle")}
            message={t("route.stripMessage")}
            confirmLabel={t("route.stripConfirm")}
            pendingLabel={t("route.stripping")}
            pending={stripRoute.isPending}
            error={stripRoute.error ? errorMessage(toErrorCode(stripRoute.error)) : undefined}
            onCancel={closeStrip}
            onConfirm={() =>
              stripRoute.mutate(undefined, {
                onSuccess: () => {
                  closeStrip();
                  backToRoute();
                },
              })
            }
          />
        </>
      ) : null}
    </div>
  );
};
