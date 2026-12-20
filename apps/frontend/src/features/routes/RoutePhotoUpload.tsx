import { toErrorCode } from "@repo/shared/client";
import { useId, useRef, useState, type ChangeEvent } from "react";
import { useUploadRoutePhoto } from "../../api/routes";
import { Button } from "../../components/Button";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { useMessages } from "../../lib/messages";
import { preparePhoto } from "../../lib/preparePhoto";
import styles from "./RoutePhotoUpload.module.css";

type RoutePhotoUploadProps = {
  routeId: string;
  hasPhoto: boolean;
  // A new photo removes the holds, so the setter confirms first.
  holdCount: number;
  onUploaded: () => void;
};

// Picks a photo, scales it down and uploads it as the route's photo.
export const RoutePhotoUpload = ({ routeId, hasPhoto, holdCount, onUploaded }: RoutePhotoUploadProps) => {
  const { errorMessage, t } = useMessages();
  const upload = useUploadRoutePhoto(routeId);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preparing, setPreparing] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const pick = () => {
    upload.reset();
    setUnreadable(false);
    inputRef.current?.click();
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // The same file can be chosen again after an error.
    event.target.value = "";
    if (!file) {
      return;
    }
    setPreparing(true);
    try {
      const photo = await preparePhoto(file);
      upload.mutate(photo, { onSuccess: onUploaded });
    } catch {
      setUnreadable(true);
    } finally {
      setPreparing(false);
    }
  };

  const pending = preparing || upload.isPending;
  const label = hasPhoto ? t("routePhoto.replace") : t("routePhoto.add");

  return (
    <div className={styles.upload}>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/*"
        className={styles.input}
        tabIndex={-1}
        aria-label={label}
        onChange={(event) => void onFile(event)}
      />
      <Button variant="secondary" pending={pending} onClick={() => (holdCount > 0 ? setConfirming(true) : pick())}>
        {pending ? t("routePhoto.uploading") : label}
      </Button>
      {unreadable ? <p role="alert">{t("routePhoto.unreadable")}</p> : null}
      {upload.error ? <p role="alert">{errorMessage(toErrorCode(upload.error))}</p> : null}
      <ConfirmDialog
        open={confirming}
        title={t("routePhoto.replaceTitle")}
        message={t("routePhoto.replaceMessage", { count: holdCount })}
        confirmLabel={t("routePhoto.replaceConfirm")}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          pick();
        }}
      />
    </div>
  );
};
