import type { ReactNode } from "react";
import { useMessages } from "../../lib/messages";
import styles from "./SessionBar.module.css";

type SessionBarProps = {
  // The session's date, or the month when it has no sessions.
  title: string;
  // How many attended; undefined without a session.
  count: string | undefined;
  canGoBack: boolean;
  onStep: (direction: -1 | 1) => void;
  // Notices about ticks, in view wherever the list is scrolled to.
  children: ReactNode;
};

// Phone: which session is being ticked and how many came, always on screen.
export const SessionBar = ({ title, count, canGoBack, onStep, children }: SessionBarProps) => {
  const { t } = useMessages();
  return (
    <div className={styles.bar}>
      <nav className={styles.nav} aria-label={t("attendance.sessionNav")}>
        <button
          type="button"
          className={styles.arrow}
          onClick={() => onStep(-1)}
          disabled={!canGoBack}
          aria-label={t("attendance.previousSession")}
        >
          ‹
        </button>
        <div className={styles.label}>
          <p className={styles.title} aria-live="polite">
            {title}
          </p>
          {count ? <p className={styles.count}>{count}</p> : null}
        </div>
        <button type="button" className={styles.arrow} onClick={() => onStep(1)} aria-label={t("attendance.nextSession")}>
          ›
        </button>
      </nav>
      {children}
    </div>
  );
};
