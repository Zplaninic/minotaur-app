import { useCallback, useEffect, useRef, useState } from "react";

// "idle": nothing changed yet, so nothing was saved.
export type AutosaveStatus = "idle" | "saved" | "unsaved" | "saving" | "error";

type AutosaveOptions = {
  delayMs: number;
  // While true, changes wait, e.g. during a drag.
  paused?: boolean;
};

// Saves value delayMs after it last changed. Saves run one at a time and
// always send the newest value; a failed save is tried again on the next
// change or by calling flush. Unsaved changes are saved when the component
// unmounts, and the browser asks before the page is closed.
export const useAutosave = <T>(
  value: T,
  save: (value: T) => Promise<unknown>,
  { delayMs, paused = false }: AutosaveOptions,
) => {
  const [savedValue, setSavedValue] = useState(value);
  const [phase, setPhase] = useState<"idle" | "saving" | "error" | "saved">("idle");
  const latest = useRef(value);
  const saved = useRef(value);
  const saveRef = useRef(save);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));

  useEffect(() => {
    latest.current = value;
    saveRef.current = save;
  });

  // Resolves to whether the newest value is saved.
  const flush = useCallback((): Promise<boolean> => {
    queue.current = queue.current.then(async () => {
      const next = latest.current;
      if (Object.is(next, saved.current)) {
        return true;
      }
      setPhase("saving");
      try {
        await saveRef.current(next);
      } catch {
        setPhase("error");
        return false;
      }
      saved.current = next;
      setSavedValue(next);
      setPhase("saved");
      return true;
    });
    return queue.current;
  }, []);

  const dirty = !Object.is(value, savedValue);

  // Back at the saved value, e.g. by undo, after a failed save: nothing is left to retry.
  if (phase === "error" && !dirty) {
    setPhase("idle");
  }

  useEffect(() => {
    if (!dirty || paused) {
      return;
    }
    const timer = setTimeout(() => void flush(), delayMs);
    return () => clearTimeout(timer);
  }, [value, dirty, paused, delayMs, flush]);

  useEffect(() => () => void flush(), [flush]);

  const status: AutosaveStatus =
    phase === "saving" || phase === "error" ? phase : dirty ? "unsaved" : phase === "saved" ? "saved" : "idle";

  useEffect(() => {
    if (status === "saved" || status === "idle") {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  return { status, flush };
};
