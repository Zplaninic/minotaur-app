import type { HoldColorResponse } from "@repo/shared";
import { toErrorCode, validateHoldColorDraft, type HoldColorDraft } from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useSaveHoldColor } from "../../api/holdColors";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { holdColorFieldErrorKey, useMessages } from "../../lib/messages";
import styles from "./RouteForm.module.css";

type HoldColorFormProps = {
  // The color to edit; without one the form adds a color.
  color?: HoldColorResponse | undefined;
  onCancel?: () => void;
  onSaved?: () => void;
};

// A new color starts as the native color picker's black.
const emptyDraft: HoldColorDraft = { name: "", hex: "#000000" };

export const HoldColorForm = ({ color, onCancel, onSaved }: HoldColorFormProps) => {
  const { errorMessage, t } = useMessages();
  const saveColor = useSaveHoldColor(color?.id);
  const [draft, setDraft] = useState<HoldColorDraft>(() => (color ? { name: color.name, hex: color.hex } : emptyDraft));
  const [submitted, setSubmitted] = useState(false);
  const validation = validateHoldColorDraft(draft);
  const errors = submitted && !validation.ok ? validation.errors : {};
  const fieldError = (field: keyof HoldColorDraft) => {
    const code = errors[field];
    return code ? t(holdColorFieldErrorKey(code)) : undefined;
  };
  const formError = saveColor.error
    ? toErrorCode(saveColor.error) === "CONFLICT"
      ? t("holdColorForm.error.taken")
      : errorMessage(toErrorCode(saveColor.error))
    : undefined;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (validation.ok) {
      saveColor.mutate(validation.body, {
        onSuccess: () => {
          setSubmitted(false);
          if (!color) {
            setDraft(emptyDraft);
          }
          onSaved?.();
        },
      });
    }
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <div className={styles.grid}>
        <TextField
          label={t("holdColorForm.name")}
          autoComplete="off"
          value={draft.name}
          onChange={(name) => setDraft((current) => ({ ...current, name }))}
          error={fieldError("name")}
          required
        />
        <TextField
          label={t("holdColorForm.hex")}
          type="color"
          value={draft.hex}
          onChange={(hex) => setDraft((current) => ({ ...current, hex }))}
          error={fieldError("hex")}
          required
        />
      </div>
      {formError ? (
        <p role="alert" className={styles.formError}>
          {formError}
        </p>
      ) : null}
      <div className={styles.actions}>
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
        ) : null}
        <Button type="submit" pending={saveColor.isPending}>
          {color ? t("holdColorForm.save") : t("holdColorForm.add")}
        </Button>
      </div>
    </form>
  );
};
