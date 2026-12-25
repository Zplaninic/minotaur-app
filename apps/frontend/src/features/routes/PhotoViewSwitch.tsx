import { useMessages } from "../../lib/messages";
import styles from "./PhotoViewSwitch.module.css";

type PhotoViewSwitchProps = {
  fullColor: boolean;
  onChange: (fullColor: boolean) => void;
};

// Gray wall with the holds in color, or the whole photo in color.
export const PhotoViewSwitch = ({ fullColor, onChange }: PhotoViewSwitchProps) => {
  const { t } = useMessages();
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{t("route.view.label")}</legend>
      <button type="button" className={styles.option} aria-pressed={!fullColor} onClick={() => onChange(false)}>
        {t("route.view.highlight")}
      </button>
      <button type="button" className={styles.option} aria-pressed={fullColor} onClick={() => onChange(true)}>
        {t("route.view.fullColor")}
      </button>
    </fieldset>
  );
};
