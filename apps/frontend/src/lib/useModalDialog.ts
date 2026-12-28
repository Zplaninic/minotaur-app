import { useBlocker } from "@tanstack/react-router";
import { useEffect, useRef, type RefObject, type SyntheticEvent } from "react";

type ModalDialog = {
  ref: RefObject<HTMLDialogElement | null>;
  onCancel: (event: SyntheticEvent<HTMLDialogElement>) => void;
};

// Opens and closes a native <dialog> with the open flag. Escape and the
// browser's Back call onClose, which decides whether it closes.
export const useModalDialog = (open: boolean, onClose: () => void): ModalDialog => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // On a phone, Back is how people close a popup: it must not leave the page under it.
  useBlocker({
    shouldBlockFn: ({ action }) => {
      const back = action === "BACK";
      if (back) {
        onClose();
      }
      return back;
    },
    enableBeforeUnload: false,
    disabled: !open,
  });

  const onCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    // A file picker inside the dialog sends its own cancel event up here.
    if (event.target === event.currentTarget) {
      event.preventDefault();
      onClose();
    }
  };

  return { ref, onCancel };
};
