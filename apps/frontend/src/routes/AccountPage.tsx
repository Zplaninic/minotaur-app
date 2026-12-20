import { ChangePasswordForm } from "../features/account/ChangePasswordForm";
import { useMessages } from "../lib/messages";
import styles from "./AccountPage.module.css";

// The logged-in member's own account, for every role that can log in.
export const AccountPage = () => {
  const { t } = useMessages();
  return (
    <div className={styles.page}>
      <h1>{t("account.title")}</h1>
      <ChangePasswordForm />
    </div>
  );
};
