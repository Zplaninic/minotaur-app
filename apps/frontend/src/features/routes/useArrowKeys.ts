import { useEffect, useLayoutEffect, useRef } from "react";

type Moves = { previous?: (() => void) | undefined; next?: (() => void) | undefined };

// Where the arrow keys already do something: move the cursor, pick a star.
const usesArrows = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest("input, textarea, select, [contenteditable]") !== null;

// The left and right arrow keys, unless the person is in a field or a popup is open.
export const useArrowKeys = (moves: Moves): void => {
  const latest = useRef(moves);
  useLayoutEffect(() => {
    latest.current = moves;
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // With a modifier they belong to the browser, e.g. Alt+Left goes back.
      const modified = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
      if (event.defaultPrevented || event.repeat || modified || usesArrows(event.target)) {
        return;
      }
      if (document.querySelector("dialog[open]")) {
        return;
      }
      if (event.key === "ArrowLeft") {
        latest.current.previous?.();
      } else if (event.key === "ArrowRight") {
        latest.current.next?.();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
};
