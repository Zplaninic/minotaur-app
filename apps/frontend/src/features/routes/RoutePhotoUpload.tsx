import { toErrorCode } from "@repo/shared/client";
import { useId, useRef, useState, type ChangeEvent } from "react";
import { useUploadRoutePhoto } from "../../api/routes";
import { Button } from "../../components/Button";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { useMessages } from "../../lib/messages";
import { preparePhoto } from "../../lib/preparePhoto";
import styles from "./RoutePhotoUpload.module.css";

type PhotoSource = "camera" | "file";

type RoutePhotoUploadProps = {
  routeId: string;
  hasPhoto: boolean;
  // A new photo removes the holds, so the setter confirms first.
  holdCount: number;
  onUploaded: () => void;
};

// Takes a photo with the phone's camera or picks one, scales it down and
// uploads it as the route's photo.
export const RoutePhotoUpload = ({ routeId, hasPhoto, holdCount, onUploaded }: RoutePhotoUploadProps) => {
  const { errorMessage, t } = useMessages();
  const upload = useUploadRoutePhoto(routeId);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [preparing, setPreparing] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  // Which way of adding a photo waits for the setter to confirm.
  const [confirming, setConfirming] = useState<PhotoSource | null>(null);

  const pick = (source: PhotoSource) => {
    upload.reset();
    setUnreadable(false);
    (source === "camera" ? cameraRef : inputRef).current?.click();
  };
  const start = (source: PhotoSource) => (holdCount > 0 ? setConfirming(source) : pick(source));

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
      {/* capture opens the camera instead of the picker on phones and tablets. */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className={styles.input}
        tabIndex={-1}
        aria-label={t("routePhoto.take")}
        onChange={(event) => void onFile(event)}
      />
      <div className={styles.buttons}>
        <Button
          variant={hasPhoto ? "secondary" : "primary"}
          className={styles.camera}
          disabled={pending}
          onClick={() => start("camera")}
        >
          {t("routePhoto.take")}
        </Button>
        <Button variant="secondary" pending={pending} onClick={() => start("file")}>
          {pending ? t("routePhoto.uploading") : label}
        </Button>
      </div>
      {unreadable ? <p role="alert">{t("routePhoto.unreadable")}</p> : null}
      {upload.error ? <p role="alert">{errorMessage(toErrorCode(upload.error))}</p> : null}
      <ConfirmDialog
        open={confirming !== null}
        title={t("routePhoto.replaceTitle")}
        message={t("routePhoto.replaceMessage")}
        confirmLabel={confirming === "camera" ? t("routePhoto.take") : t("routePhoto.replaceConfirm")}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          setConfirming(null);
          if (confirming) {
            pick(confirming);
          }
        }}
      />
    </div>
  );
};
