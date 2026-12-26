import { Link, Outlet } from "@tanstack/react-router";
import { useAbility } from "../api/auth";
import { useMessages } from "../lib/messages";
import styles from "./SettingsPage.module.css";

// Admin settings: a list of sections beside the section that is open.
export const SettingsPage = () => {
  const { t } = useMessages();
  const ability = useAbility();

  if (!ability.can("read", "Team")) {
    return <p role="alert">{t("auth.noAccess")}</p>;
  }

  return (
    <div className={styles.page}>
      <h1>{t("settings.title")}</h1>
      <div className={styles.layout}>
        <nav className={styles.sections} aria-label={t("settings.sections")}>
          <Link to="/settings/team" className={styles.section} activeProps={{ "aria-current": "page" }}>
            {t("settings.team")}
          </Link>
          {ability.can("read", "Climber") ? (
            <Link to="/settings/climbers" className={styles.section} activeProps={{ "aria-current": "page" }}>
              {t("settings.climbers")}
            </Link>
          ) : null}
          {ability.can("read", "Org") ? (
            <Link to="/settings/signup" className={styles.section} activeProps={{ "aria-current": "page" }}>
              {t("settings.signup")}
            </Link>
          ) : null}
          {ability.can("read", "AuditEvent") ? (
            <Link to="/settings/activity" className={styles.section} activeProps={{ "aria-current": "page" }}>
              {t("settings.activity")}
            </Link>
          ) : null}
        </nav>
        <div className={styles.content}>
          <Outlet />
        </div>
      </div>
    </div>
  );
};
