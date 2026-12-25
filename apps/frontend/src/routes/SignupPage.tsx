import { Link, Navigate, useNavigate, useSearch } from "@tanstack/react-router";
import { useMe } from "../api/auth";
import { Logo } from "../components/Logo";
import { SignupForm } from "../features/auth/SignupForm";
import { useMessages } from "../lib/messages";
import styles from "./LoginPage.module.css";

// Opened from the gym's signup link or QR code, which carries the join code.
export const SignupPage = () => {
  const { t } = useMessages();
  const me = useMe();
  const navigate = useNavigate();
  const { code } = useSearch({ from: "/signup" });

  if (me.data) {
    return <Navigate to="/" replace />;
  }

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.brand}>
          <Logo variant="club" alt={t("app.clubName")} />
        </div>
        <h1 className={styles.title}>{t("signup.title")}</h1>
        {code ? (
          <>
            <p>{t("signup.intro")}</p>
            <SignupForm joinCode={code} onSignedUp={() => void navigate({ to: "/routes", replace: true })} />
          </>
        ) : (
          <p role="alert">{t("signup.noCode")}</p>
        )}
        <p>
          <Link to="/login">{t("signup.loginLink")}</Link>
        </p>
      </div>
    </main>
  );
};
