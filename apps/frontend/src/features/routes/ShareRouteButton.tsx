import { useState } from "react";
import { Button } from "../../components/Button";
import { useMessages } from "../../lib/messages";
import styles from "./ShareRouteButton.module.css";

type ShareResult = "copied" | "failed" | null;

// Opens the device's share sheet where there is one, otherwise copies the
// route's address.
export const ShareRouteButton = ({ title }: { title: string }) => {
  const { t } = useMessages();
  const [result, setResult] = useState<ShareResult>(null);

  const share = async () => {
    const url = window.location.href;
    if (typeof navigator.share === "function") {
      // Closing the share sheet rejects; there is nothing to report then.
      await navigator.share({ title, url }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  };

  return (
    <div className={styles.share}>
      <Button variant="secondary" onClick={() => void share()}>
        {t("route.share")}
      </Button>
      {result === "copied" ? <output className={styles.result}>{t("route.shareCopied")}</output> : null}
      {result === "failed" ? (
        <p className={styles.result} role="alert">
          {t("route.shareFailed")}
        </p>
      ) : null}
    </div>
  );
};
