import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useAbility } from "../api/auth";
import { NoAccess } from "../components/NoAccess";
import { useMessages } from "../lib/messages";
import styles from "./SettingsPage.module.css";

// Admin settings: a list of sections beside the section that is open.
export const SettingsPage = () => {
  const { t } = useMessages();
  const ability = useAbility();
  const path = useLocation({ select: (location) => location.pathname });
  const sections = useRef<HTMLElement>(null);

  // On a phone the sections scroll sideways: keep the open one in view.
  useEffect(() => {
    const nav = sections.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && current) {
      nav.scrollLeft += current.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - current.offsetWidth) / 2;
    }
  }, [path]);

  if (!ability.can("read", "Team")) {
    return <NoAccess />;
  }

  return (
    <div className={styles.page}>
      <h1>{t("settings.title")}</h1>
      <div className={styles.layout}>
        <nav ref={sections} className={styles.sections} aria-label={t("settings.sections")}>
          <Link to="/settings/team" className={styles.section} activeProps={{ "aria-current": "page" }}>
            {t("settings.team")}
          </Link>
          {ability.can("read", "Climber") ? (
            <Link to="/settings/climbers" className={styles.section} activeProps={{ "aria-current": "page" }}>
              {t("settings.climbers")}
            </Link>
          ) : null}
          {ability.can("delete", "Member") ? (
            <Link to="/settings/archived-members" className={styles.section} activeProps={{ "aria-current": "page" }}>
              {t("settings.archivedMembers")}
            </Link>
          ) : null}
          {ability.can("read", "Org") ? (
            <Link to="/settings/signup" className={styles.section} activeProps={{ "aria-current": "page" }}>
              {t("settings.signup")}
            </Link>
          ) : null}
          {ability.can("update", "GradeBand") ? (
            <Link to="/settings/grade-colors" className={styles.section} activeProps={{ "aria-current": "page" }}>
              {t("settings.gradeColors")}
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
