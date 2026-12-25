import { ascentStatus, type RouteLogCounts } from "@repo/shared";
import { formatNumber } from "../../lib/format";
import { ascentStatusKey, useMessages } from "../../lib/messages";
import styles from "./RouteLogStats.module.css";

// Everyone's logs of the route: a bar per status, then the totals.
export const RouteLogStats = ({ counts }: { counts: RouteLogCounts }) => {
  const { t } = useMessages();
  const most = Math.max(1, ...ascentStatus.options.map((status) => counts[status]));
  const totals = [
    { label: t("route.stats.climbed"), value: counts.flash + counts.sent },
    { label: t("route.stats.inProgress"), value: counts.project + counts.attempt },
    {
      label: t("route.stats.logs"),
      value: ascentStatus.options.reduce((sum, status) => sum + counts[status], 0),
    },
  ];

  return (
    <>
      <ul className={styles.bars} aria-label={t("route.stats.chart")}>
        {ascentStatus.options.map((status) => (
          <li key={status} className={styles.column}>
            <span className={styles.count} aria-hidden="true">
              {formatNumber(counts[status])}
            </span>
            <span className={styles.track} aria-hidden="true">
              <span
                className={[styles.bar, styles[status]].join(" ")}
                style={{ blockSize: `${(counts[status] / most) * 100}%` }}
              />
            </span>
            <span className={styles.label}>
              <span aria-hidden="true">{t(ascentStatusKey(status))}</span>
              <span className={styles.visuallyHidden}>
                {t("route.stats.bar", { status: t(ascentStatusKey(status)), count: formatNumber(counts[status]) })}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <dl className={styles.totals}>
        {totals.map((total) => (
          <div key={total.label} className={styles.total}>
            <dt>{total.label}</dt>
            <dd>{formatNumber(total.value)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
};
