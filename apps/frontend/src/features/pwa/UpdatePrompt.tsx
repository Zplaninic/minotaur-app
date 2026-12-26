import { useRegisterSW } from "virtual:pwa-register/react";
import { Button } from "../../components/Button";
import { useMessages } from "../../lib/messages";
import styles from "./AppNotices.module.css";

// A new version is installed in the background; it takes over only when the
// member chooses to reload, so nothing being typed is lost.
export const UpdatePrompt = () => {
  const { t } = useMessages();
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  if (!needRefresh) {
    return null;
  }
  return (
    <output className={styles.notice}>
      <p>{t("pwa.updateReady")}</p>
      <Button onClick={() => void updateServiceWorker()}>{t("pwa.reload")}</Button>
    </output>
  );
};
