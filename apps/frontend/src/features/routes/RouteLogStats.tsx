import { ascentStatus, type RouteLogCounts } from "@repo/shared";
import { formatNumber } from "../../lib/format";
import { ascentStatusKey, useMessages } from "../../lib/messages";
import styles from "./RouteLogStats.module.css";

// Everyone's logs of the route: one bar split by status, its legend, then the totals.
export const RouteLogStats = ({ counts }: { counts: RouteLogCounts }) => {
  const { t } = useMessages();
  const total = ascentStatus.options.reduce((sum, status) => sum + counts[status], 0);
  const totals = [
    { label: t("route.stats.climbed"), value: counts.flash + counts.sent },
    { label: t("route.stats.inProgress"), value: counts.project + counts.attempt },
    { label: t("route.stats.logs"), value: total },
  ];

  return (
    <div className={styles.stats}>
      {total > 0 ? (
        <div className={styles.bar} aria-hidden="true">
          {ascentStatus.options
            .filter((status) => counts[status] > 0)
            .map((status) => (
              <span key={status} className={styles[status]} style={{ flexGrow: counts[status] }} />
            ))}
        </div>
      ) : null}
      <ul className={styles.legend} aria-label={t("route.stats.chart")}>
        {ascentStatus.options.map((status) => (
          <li key={status} className={styles.legendItem}>
            <span className={[styles.swatch, styles[status]].join(" ")} aria-hidden="true" />
            {t("route.stats.bar", { status: t(ascentStatusKey(status)), count: formatNumber(counts[status]) })}
          </li>
        ))}
      </ul>
      <dl className={styles.totals}>
        {totals.map((item) => (
          <div key={item.label} className={styles.total}>
            <dt>{item.label}</dt>
            <dd>{formatNumber(item.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
