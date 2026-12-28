import { Button } from "../../components/Button";
import { formatPercent } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./PhotoZoomControls.module.css";
import { MAX_ZOOM, MIN_ZOOM } from "./usePhotoZoom";

const ZOOM_STEP = 1.6;

type PhotoZoomControlsProps = {
  zoom: number;
  // Zooms by a factor.
  onZoom: (factor: number) => void;
};

// Zoom without two fingers: for the mouse, the keyboard and one hand.
export const PhotoZoomControls = ({ zoom, onZoom }: PhotoZoomControlsProps) => {
  const { t } = useMessages();
  return (
    <fieldset className={styles.zoom} aria-label={t("holdEditor.zoom")}>
      <Button
        variant="secondary"
        className={styles.button}
        disabled={zoom <= MIN_ZOOM}
        aria-label={t("holdEditor.zoomOut")}
        onClick={() => onZoom(1 / ZOOM_STEP)}
      >
        −
      </Button>
      <output>{formatPercent(zoom)}</output>
      <Button
        variant="secondary"
        className={styles.button}
        disabled={zoom >= MAX_ZOOM}
        aria-label={t("holdEditor.zoomIn")}
        onClick={() => onZoom(ZOOM_STEP)}
      >
        +
      </Button>
    </fieldset>
  );
};
