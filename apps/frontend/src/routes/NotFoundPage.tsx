import { Link } from "@tanstack/react-router";
import { Logo } from "../components/Logo";
import { useMessages } from "../lib/messages";
import styles from "./LoginPage.module.css";

export const NotFoundPage = () => {
  const { t } = useMessages();
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <Logo variant="club" alt={t("app.clubName")} />
        </div>
        <h1 className={styles.title}>{t("notFound.title")}</h1>
        <p>
          <Link to="/">{t("notFound.home")}</Link>
        </p>
      </div>
    </main>
  );
};
