import { useEffect, useRef, useState } from "react";

// How long typing must pause before a search goes out.
export const SEARCH_DEBOUNCE_MS = 300;

// The text of a search field whose applied value lives elsewhere, such as the
// address. Typing is applied, trimmed, once it pauses; when the applied value
// changes from outside, the field follows it.
export const useSearchInput = (applied: string, onApply: (search: string) => void) => {
  const [text, setText] = useState(applied);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    // Text still waiting to be applied is newer than the applied value.
    if (timer.current === undefined) {
      setText((current) => (current.trim() === applied ? current : applied));
    }
  }, [applied]);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      timer.current = undefined;
    },
    [],
  );

  const change = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      onApply(next.trim());
    }, SEARCH_DEBOUNCE_MS);
  };

  return [text, change] as const;
};
