import { useCallback, useEffect, useRef, type RefObject } from "react";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const fieldsIn = (container: HTMLElement | null) =>
  container?.querySelectorAll<Field>("input, select, textarea") ?? [];

const valueOf = (field: Field): string =>
  field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")
    ? String(field.checked)
    : field.value;

// Tells whether a field in the container differs from how it was before the
// person touched it. Fields can appear later, e.g. after loading, so new ones
// are noted on every press and focus, both of which come before an edit.
export const useEditedFields = (container: RefObject<HTMLElement | null>, active: boolean): (() => boolean) => {
  const initial = useRef(new WeakMap<Field, string>());

  useEffect(() => {
    const element = container.current;
    if (!active || !element) {
      return undefined;
    }
    const note = () => {
      for (const field of fieldsIn(element)) {
        if (!initial.current.has(field)) {
          initial.current.set(field, valueOf(field));
        }
      }
    };
    note();
    element.addEventListener("pointerdown", note, true);
    element.addEventListener("focusin", note, true);
    return () => {
      element.removeEventListener("pointerdown", note, true);
      element.removeEventListener("focusin", note, true);
    };
  }, [container, active]);

  return useCallback(
    () =>
      [...fieldsIn(container.current)].some((field) => {
        const before = initial.current.get(field);
        return before !== undefined && before !== valueOf(field);
      }),
    [container],
  );
};
