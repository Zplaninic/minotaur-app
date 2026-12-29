import type { RouteHold, RouteResponse } from "@repo/shared";
import { useState, type CSSProperties } from "react";
import { routePhotoUrl } from "../../api/routes";
import { FullScreenDialog } from "../../components/FullScreenDialog";
import { useMessages } from "../../lib/messages";
import { useNarrowScreen } from "../../lib/useNarrowScreen";
import { HoldRoleLegend } from "./HoldRoleLegend";
import { PhotoViewSwitch } from "./PhotoViewSwitch";
import { RoutePhoto } from "./RoutePhoto";
import styles from "./RoutePhotoPanel.module.css";
import { RoutePhotoViewer } from "./RoutePhotoViewer";
import { useSwipe, type SwipeMoves } from "./useSwipe";

type RoutePhotoPanelProps = {
  route: Pick<RouteResponse, "id" | "photo" | "holdCount">;
  // Undefined while they load.
  holds: readonly RouteHold[] | undefined;
  title: string;
  // Where a swipe over the photo leads.
  swipe: SwipeMoves;
};

// The route on its wall. Pressing the photo opens it on the whole screen; on
// a phone the switch to full color is there, so the photo comes first here.
export const RoutePhotoPanel = ({ route, holds, title, swipe }: RoutePhotoPanelProps) => {
  const { t } = useMessages();
  const narrow = useNarrowScreen();
  const [fullColor, setFullColor] = useState(false);
  const [viewing, setViewing] = useState(false);
  const swipeRef = useSwipe<HTMLDivElement>(swipe);

  if (!route.photo) {
    return (
      <div ref={swipeRef} className={styles.swipe}>
        <p className={styles.state}>{t("route.noPhoto")}</p>
      </div>
    );
  }
  const { width, height, version } = route.photo;
  const photo = {
    src: routePhotoUrl(route.id, version),
    previewSrc: routePhotoUrl(route.id, version, "small"),
    width,
    height,
    holds: holds ?? [],
    holdsPending: holds === undefined && route.holdCount > 0,
    fullColor,
    label: t("route.photoLabel", { title }),
  };
  const hasHolds = route.holdCount > 0;
  const close = () => setViewing(false);

  return (
    <>
      {hasHolds && !narrow ? <PhotoViewSwitch fullColor={fullColor} onChange={setFullColor} /> : null}
      <div ref={swipeRef} className={styles.swipe}>
        <button
          type="button"
          className={styles.open}
          // Lets the photo shrink to fit the screen's height while it stays in view.
          style={{ "--photo-ratio": width / height } as CSSProperties}
          onClick={() => setViewing(true)}
          aria-label={t("route.openPhoto", { title })}
        >
          <RoutePhoto {...photo} className={styles.photo} />
        </button>
      </div>
      {hasHolds ? <HoldRoleLegend /> : <p>{t("route.noHolds")}</p>}
      <FullScreenDialog open={viewing} onClose={close} label={photo.label}>
        <RoutePhotoViewer {...photo} onFullColorChange={setFullColor} onClose={close} />
      </FullScreenDialog>
    </>
  );
};
