import { useRef, useState, type ReactNode } from "react";
import { useMessages } from "../lib/messages";
import { useEditedFields } from "../lib/useEditedFields";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal } from "./Modal";

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
};

// A popup, usually with a form. Closing it asks first when a field was edited;
// a form's own Cancel button closes it at once.
export const Dialog = ({ open, onClose, title, children }: DialogProps) => {
  const { t } = useMessages();
  const content = useRef<HTMLDivElement>(null);
  const hasEdits = useEditedFields(content, open);
  const [asking, setAsking] = useState(false);

  // The form can close the popup while the question shows, e.g. once it has saved.
  if (!open && asking) {
    setAsking(false);
  }

  const requestClose = () => {
    if (asking) {
      setAsking(false);
    } else if (hasEdits()) {
      setAsking(true);
    } else {
      onClose();
    }
  };

  return (
    <>
      <Modal open={open} onClose={requestClose} title={title} contentRef={content}>
        {children}
      </Modal>
      <ConfirmDialog
        open={open && asking}
        title={t("discard.title")}
        message={t("discard.text")}
        confirmLabel={t("discard.confirm")}
        cancelLabel={t("discard.keep")}
        onConfirm={onClose}
        onCancel={() => setAsking(false)}
      />
    </>
  );
};
