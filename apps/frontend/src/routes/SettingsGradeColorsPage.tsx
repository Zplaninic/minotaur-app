import { GradeBandsManager } from "../features/routes/GradeBandsManager";
import { useMessages } from "../lib/messages";
import styles from "./SettingsPage.module.css";

// The grade bands that color the routes.
export const SettingsGradeColorsPage = () => {
  const { t } = useMessages();
  return (
    <>
      <div className={styles.header}>
        <h2 id="grade-colors-title">{t("routeSetup.title")}</h2>
      </div>
      <GradeBandsManager />
    </>
  );
};
