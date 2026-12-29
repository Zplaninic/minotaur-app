import { splitFullName, type FullName } from "@repo/shared/client";
import type { ClipboardEvent } from "react";

// onPaste for a name input: a pasted full name fills both name and surname.
// Pastes normally when that would overwrite a surname or part of a typed name.
export const pasteFullName =
  (surname: string, onFullName: (fullName: FullName) => void) =>
  (event: ClipboardEvent<HTMLInputElement>): void => {
    const { selectionStart, selectionEnd, value } = event.currentTarget;
    const replacesAll = selectionStart === 0 && selectionEnd === value.length;
    const fullName = splitFullName(event.clipboardData.getData("text"));
    if (!fullName || !replacesAll || surname.trim() !== "") {
      return;
    }
    event.preventDefault();
    onFullName(fullName);
  };
