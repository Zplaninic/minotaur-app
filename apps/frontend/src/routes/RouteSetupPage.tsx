import { Link } from "@tanstack/react-router";
import { useAbility } from "../api/auth";
import { GradeBandsManager } from "../features/routes/GradeBandsManager";
import { useMessages } from "../lib/messages";
import styles from "./RouteSetupPage.module.css";

// The grade bands that color the routes.
export const RouteSetupPage = () => {
  const { t } = useMessages();
  const ability = useAbility();

  if (!ability.can("update", "GradeBand")) {
    return <p role="alert">{t("auth.noAccess")}</p>;
  }

  return (
    <div className={styles.page}>
      <Link to="/routes" className={styles.back}>
        {t("route.back")}
      </Link>
      <h1 id="route-setup-title">{t("routeSetup.title")}</h1>
      <GradeBandsManager />
    </div>
  );
};
