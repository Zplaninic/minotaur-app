import { SignupLink } from "../features/settings/SignupLink";
import { useMessages } from "../lib/messages";
import styles from "./SettingsPage.module.css";

// The link climbers sign up with, e.g. printed as a QR code at the front desk.
export const SettingsSignupPage = () => {
  const { t } = useMessages();
  return (
    <>
      <div className={styles.header}>
        <h2>{t("signupLink.title")}</h2>
      </div>
      <p>{t("signupLink.intro")}</p>
      <SignupLink />
    </>
  );
};
