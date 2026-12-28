import { Link } from "@tanstack/react-router";
import { useMessages } from "../lib/messages";
import styles from "./NoAccess.module.css";

// Shown in place of a page the user's role may not open.
export const NoAccess = () => {
  const { t } = useMessages();
  return (
    <div className={styles.box} role="alert">
      <p>{t("auth.noAccess")}</p>
      <Link to="/">{t("notFound.home")}</Link>
    </div>
  );
};
