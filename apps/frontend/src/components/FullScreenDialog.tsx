import type { ReactNode } from "react";
import { useModalDialog } from "../lib/useModalDialog";
import styles from "./FullScreenDialog.module.css";

type FullScreenDialogProps = {
  open: boolean;
  // Called for Escape and the browser's Back; the content brings its own close button.
  onClose: () => void;
  label: string;
  children: ReactNode;
};

// A dialog that covers the whole screen, for something to look at closely.
export const FullScreenDialog = ({ open, onClose, label, children }: FullScreenDialogProps) => {
  const { ref, onCancel } = useModalDialog(open, onClose);
  return (
    <dialog ref={ref} className={styles.dialog} aria-label={label} onCancel={onCancel}>
      {open ? children : null}
    </dialog>
  );
};
