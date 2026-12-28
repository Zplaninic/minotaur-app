import { toErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useMe } from "../../api/auth";
import { useDeleteRouteLog, useRouteLogs } from "../../api/routes";
import { Button } from "../../components/Button";
import { LoadingState } from "../../components/LoadingState";
import { formatCalendarDate, formatNumber, formatPersonName } from "../../lib/format";
import { ascentStatusKey, useMessages } from "../../lib/messages";
import styles from "./RouteLogList.module.css";

// Enough to see who climbed it lately; the rest open on request.
const LOGS_SHOWN = 3;

// Everyone's sends, then the member's own attempts, each newest climb first.
// Members delete their own logs.
export const RouteLogList = ({ routeId }: { routeId: string }) => {
  const { errorMessage, t } = useMessages();
  const me = useMe();
  const logs = useRouteLogs(routeId);
  const deleteLog = useDeleteRouteLog(routeId);
  const [showAll, setShowAll] = useState(false);

  if (logs.isPending) {
    return <LoadingState label={t("routeLog.loading")} />;
  }
  if (logs.isError) {
    return (
      <div role="alert" className={styles.state}>
        <p>{errorMessage(toErrorCode(logs.error))}</p>
        <div>
          <Button variant="secondary" onClick={() => void logs.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      </div>
    );
  }
  if (logs.data.items.length === 0) {
    return <p className={styles.state}>{t("routeLog.empty")}</p>;
  }

  // The member's own attempts come last, so they never push out who climbed it.
  const items = [
    ...logs.data.items.filter((log) => log.status !== "attempt"),
    ...logs.data.items.filter((log) => log.status === "attempt"),
  ];
  const shown = showAll ? items : items.slice(0, LOGS_SHOWN);

  return (
    <>
      {deleteLog.error ? <p role="alert">{errorMessage(toErrorCode(deleteLog.error))}</p> : null}
      <ul className={styles.list}>
        {shown.map((log) => (
          <li key={log.id} className={styles.item}>
            <span className={styles.who}>{formatPersonName(log.user)}</span>
            <span className={[styles.status, styles[log.status]].join(" ")}>{t(ascentStatusKey(log.status))}</span>
            {log.status === "attempt" ? <span className={styles.detail}>{t("routeLog.onlyYou")}</span> : null}
            {log.grade !== null ? <span className={styles.detail}>{t("routeLog.gradeValue", { grade: log.grade })}</span> : null}
            {log.rating !== null ? (
              <span className={styles.detail}>
                <span aria-hidden="true">★ </span>
                {t("routeLog.ratingValue", { rating: formatNumber(log.rating) })}
              </span>
            ) : null}
            <span className={styles.date}>{formatCalendarDate(log.climbedOn)}</span>
            {log.user.id === me.data?.userId ? (
              <Button
                variant="quiet"
                className={styles.delete}
                pending={deleteLog.isPending && deleteLog.variables === log.id}
                onClick={() => deleteLog.mutate(log.id)}
                aria-label={t("routeLog.deleteLabel", { date: formatCalendarDate(log.climbedOn) })}
              >
                {t("common.delete")}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {items.length > LOGS_SHOWN ? (
        <div>
          <Button variant="secondary" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
            {t(showAll ? "routeLog.showFewer" : "routeLog.showAll")}
          </Button>
        </div>
      ) : null}
    </>
  );
};
