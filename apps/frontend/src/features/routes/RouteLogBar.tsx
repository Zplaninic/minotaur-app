import { canLogFlash, isSend, type AscentStatus, type RouteResponse } from "@repo/shared";
import { mySend, toErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useMe } from "../../api/auth";
import { useDeleteRouteLog, useLogAscent, useRouteLogs } from "../../api/routes";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { formatCalendarDate, formatNumber } from "../../lib/format";
import { ascentStatusKey, useMessages } from "../../lib/messages";
import { useToday } from "../../lib/useToday";
import { climbDays } from "./climbDays";
import { countMyAttempts } from "./countMyAttempts";
import styles from "./RouteLogBar.module.css";
import { RouteLogForm } from "./RouteLogForm";

type RouteLogBarProps = {
  route: Pick<RouteResponse, "id" | "setOn" | "strippedAt" | "myBestStatus">;
};

// Phone: logging in reach of the thumb wherever the page is scrolled. One tap
// logs for today; the popup has the day, a grade and stars. Once the member
// has sent the route, the bar shows that send instead.
export const RouteLogBar = ({ route }: RouteLogBarProps) => {
  const { errorMessage, t } = useMessages();
  const today = useToday();
  const me = useMe();
  const logs = useRouteLogs(route.id);
  const logAscent = useLogAscent(route.id);
  const deleteLog = useDeleteRouteLog(route.id);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  const items = logs.data?.items ?? [];
  const send = mySend(items, me.data?.userId ?? "");
  // Known from the route while the logs still load.
  const sentStatus = send?.status ?? (route.myBestStatus && isSend(route.myBestStatus) && logs.isPending ? route.myBestStatus : null);
  const statuses: AscentStatus[] = [...(canLogFlash(route.myBestStatus) ? (["flash"] as const) : []), "redpoint", "attempt"];
  const attempts = countMyAttempts(items, me.data?.userId ?? "");
  const attemptsText = attempts > 0 ? t("routeLog.myAttempts", { count: formatNumber(attempts) }) : null;
  const saved = items.find((log) => log.id === logAscent.data?.id);
  const error = logAscent.error ?? deleteLog.error;

  const log = (status: AscentStatus) => {
    deleteLog.reset();
    logAscent.mutate({ status, climbedOn: climbDays(route, today).initial });
  };

  return (
    <section className={styles.bar} data-bottom-bar aria-label={t("routeLog.title")}>
      {error ? <p role="alert">{errorMessage(toErrorCode(error))}</p> : null}
      {saved?.status === "attempt" ? (
        <div className={styles.row}>
          <output className={styles.text}>{t("routeLog.attemptSaved")}</output>
          <Button
            variant="quiet"
            pending={deleteLog.isPending}
            onClick={() => deleteLog.mutate(saved.id)}
          >
            {t("routeLog.undo")}
          </Button>
        </div>
      ) : null}
      {sentStatus ? (
        <div className={styles.row}>
          <output className={styles.text}>
            <span className={[styles.sent, styles[sentStatus]].join(" ")}>{t(ascentStatusKey(sentStatus))}</span>
            {send ? <span>{formatCalendarDate(send.climbedOn)}</span> : null}
            {attemptsText ? <span>{attemptsText}</span> : null}
          </output>
          <Button variant="secondary" className={styles.edit} disabled={!send} onClick={() => setOpen(true)}>
            {t(send && send.grade === null && send.rating === null ? "routeLog.addOpinion" : "routeLog.edit")}
          </Button>
        </div>
      ) : (
        <div className={styles.row}>
          {statuses.map((status) => (
            <Button
              key={status}
              variant="secondary"
              className={[styles.status, styles[status]].filter(Boolean).join(" ")}
              disabled={logAscent.isPending}
              pending={logAscent.isPending && logAscent.variables.status === status}
              onClick={() => log(status)}
            >
              {t(ascentStatusKey(status))}
              {status === "attempt" && attemptsText ? (
                <>
                  <span className={styles.count} aria-hidden="true">
                    {formatNumber(attempts)}
                  </span>
                  <span className={styles.visuallyHidden}>{attemptsText}</span>
                </>
              ) : null}
            </Button>
          ))}
          <Button variant="secondary" className={styles.more} aria-label={t("routeLog.more")} onClick={() => setOpen(true)}>
            <span aria-hidden="true">⋯</span>
          </Button>
        </div>
      )}
      <Dialog open={open} onClose={close} title={t(send ? "routeLog.editTitle" : "routeLog.title")}>
        <RouteLogForm route={route} onDone={close} />
      </Dialog>
    </section>
  );
};
