import type { RouteLogCounts } from "@repo/shared";
import { formatNumber } from "../../lib/format";
import { ascentStatusKey, useMessages } from "../../lib/messages";
import styles from "./RouteLogStats.module.css";

const SENDS = ["flash", "redpoint"] as const;

// Everyone's sends of the route: one bar split into flashes and redpoints,
// its legend, then the total. Attempts are private, so they are not counted.
export const RouteLogStats = ({ counts }: { counts: RouteLogCounts }) => {
  const { t } = useMessages();
  const total = counts.flash + counts.redpoint;
  const totals = [{ label: t("route.stats.climbed"), value: total }];

  return (
    <div className={styles.stats}>
      {total > 0 ? (
        <div className={styles.bar} aria-hidden="true">
          {SENDS
            .filter((status) => counts[status] > 0)
            .map((status) => (
              <span key={status} className={styles[status]} style={{ flexGrow: counts[status] }} />
            ))}
        </div>
      ) : null}
      <ul className={styles.legend} aria-label={t("route.stats.chart")}>
        {SENDS.map((status) => (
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
