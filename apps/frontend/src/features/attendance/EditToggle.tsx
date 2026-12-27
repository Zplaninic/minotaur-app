import { useMessages } from "../../lib/messages";
import styles from "./NewMemberToggle.module.css";

type EditToggleProps = {
  editing: boolean;
  onChange: (editing: boolean) => void;
};

// Shows or hides the buttons that change the list itself, so they are out of
// the way while ticking attendance.
export const EditToggle = ({ editing, onChange }: EditToggleProps) => {
  const { t } = useMessages();
  return (
    <button type="button" className={styles.toggle} onClick={() => onChange(!editing)}>
      {t(editing ? "attendance.editDone" : "attendance.edit")}
    </button>
  );
};
