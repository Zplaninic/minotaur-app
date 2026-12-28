import { useId, type ReactNode, type Ref } from "react";
import { useMessages } from "../lib/messages";
import { useModalDialog } from "../lib/useModalDialog";
import styles from "./Modal.module.css";

type ModalProps = {
  open: boolean;
  // Called for the close button, Escape and the browser's Back.
  onClose: () => void;
  title: string;
  children: ReactNode;
  contentRef?: Ref<HTMLDivElement>;
};

// Native modal dialog: focus trap, Escape to close and the backdrop come from the browser.
export const Modal = ({ open, onClose, title, children, contentRef }: ModalProps) => {
  const { t } = useMessages();
  const { ref, onCancel } = useModalDialog(open, onClose);
  const titleId = useId();

  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId} onCancel={onCancel}>
      {open ? (
        <div ref={contentRef} className={styles.content}>
          <div className={styles.header}>
            <h2 id={titleId}>{title}</h2>
            <button type="button" className={styles.close} onClick={onClose} aria-label={t("common.close")}>
              <span aria-hidden="true">×</span>
            </button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  );
};
