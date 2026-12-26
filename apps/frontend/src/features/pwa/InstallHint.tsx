import { useState } from "react";
import { Button } from "../../components/Button";
import { useMessages } from "../../lib/messages";
import styles from "./AppNotices.module.css";
import { currentDevice, needsInstallHint, readHintDismissed, storeHintDismissed } from "./installHintDevice";

export const InstallHint = () => {
  const { t } = useMessages();
  const [hidden, setHidden] = useState(() => readHintDismissed() || !needsInstallHint(currentDevice()));
  if (hidden) {
    return null;
  }
  return (
    <output className={styles.notice}>
      <p>{t("pwa.installHint")}</p>
      <Button
        variant="secondary"
        onClick={() => {
          storeHintDismissed();
          setHidden(true);
        }}
      >
        {t("pwa.dismiss")}
      </Button>
    </output>
  );
};
