import { Link } from "@tanstack/react-router";
import { useAbility } from "../api/auth";
import { HoldColorsManager } from "../features/routes/HoldColorsManager";
import { SectorsManager } from "../features/routes/SectorsManager";
import { useMessages } from "../lib/messages";
import styles from "./RouteSetupPage.module.css";

// The sectors and hold colors routes are set in.
export const RouteSetupPage = () => {
  const { t } = useMessages();
  const ability = useAbility();

  if (!ability.can("update", "Sector") || !ability.can("update", "HoldColor")) {
    return <p role="alert">{t("auth.noAccess")}</p>;
  }

  return (
    <div className={styles.page}>
      <Link to="/routes" className={styles.back}>
        {t("route.back")}
      </Link>
      <h1>{t("routeSetup.title")}</h1>
      <div className={styles.sections}>
        <SectorsManager />
        <HoldColorsManager />
      </div>
    </div>
  );
};
