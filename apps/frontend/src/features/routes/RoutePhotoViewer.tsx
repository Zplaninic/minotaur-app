import type { RouteHold } from "@repo/shared";
import { useRef, type CSSProperties } from "react";
import { useMessages } from "../../lib/messages";
import { HoldRoleLegend } from "./HoldRoleLegend";
import { PhotoViewSwitch } from "./PhotoViewSwitch";
import { PhotoZoomControls } from "./PhotoZoomControls";
import { RoutePhoto } from "./RoutePhoto";
import styles from "./RoutePhotoViewer.module.css";
import { usePhotoZoom } from "./usePhotoZoom";

const nothingToGrab = () => false;
const nothingToStop = () => undefined;

type RoutePhotoViewerProps = {
  src: string;
  previewSrc: string;
  width: number;
  height: number;
  holds: readonly RouteHold[];
  holdsPending: boolean;
  label: string;
  fullColor: boolean;
  onFullColorChange: (fullColor: boolean) => void;
  onClose: () => void;
};

// The wall photo on the whole screen, fitted to it at first. Two fingers or
// the buttons zoom, one finger moves around.
export const RoutePhotoViewer = ({
  src,
  previewSrc,
  width,
  height,
  holds,
  holdsPending,
  label,
  fullColor,
  onFullColorChange,
  onClose,
}: RoutePhotoViewerProps) => {
  const { t } = useMessages();
  const photoRef = useRef<SVGSVGElement>(null);
  const { frameRef, zoom, zoomBy } = usePhotoZoom({ photoRef, isGrab: nothingToGrab, onPinchStart: nothingToStop });

  return (
    <div className={styles.viewer}>
      <div className={styles.top}>
        <PhotoZoomControls zoom={zoom} onZoom={zoomBy} />
        <button type="button" className={styles.close} onClick={onClose} aria-label={t("common.close")}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div ref={frameRef} className={styles.frame}>
        <RoutePhoto
          ref={photoRef}
          src={src}
          previewSrc={previewSrc}
          width={width}
          height={height}
          holds={holds}
          holdsPending={holdsPending}
          fullColor={fullColor}
          label={label}
          className={styles.photo}
          style={{ "--photo-ratio": width / height, "--zoom": zoom } as CSSProperties}
        />
      </div>
      {holds.length > 0 ? (
        <div className={styles.bottom}>
          <PhotoViewSwitch fullColor={fullColor} onChange={onFullColorChange} />
          <HoldRoleLegend />
        </div>
      ) : null}
    </div>
  );
};
