import { FRENCH_GRADES, type GradeBandResponse } from "@repo/shared";
import { toErrorCode, validateGradeBandDraft, type GradeBandDraft } from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useSaveGradeBand } from "../../api/gradeBands";
import { Button } from "../../components/Button";
import { SelectField } from "../../components/SelectField";
import { TextField } from "../../components/TextField";
import { gradeBandFieldErrorKey, useMessages } from "../../lib/messages";
import styles from "./RouteForm.module.css";

type GradeBandFormProps = {
  // The band to edit; without one the form adds a band.
  band?: GradeBandResponse | undefined;
  onCancel?: () => void;
  onSaved?: () => void;
};

// A new band starts as the native color picker's black.
const emptyDraft: GradeBandDraft = { name: "", hex: "#000000", gradeFrom: "", gradeTo: "" };

const gradeOptions = FRENCH_GRADES.map((grade) => ({ value: grade, label: grade }));

export const GradeBandForm = ({ band, onCancel, onSaved }: GradeBandFormProps) => {
  const { errorMessage, t } = useMessages();
  const saveBand = useSaveGradeBand(band?.id);
  const [draft, setDraft] = useState<GradeBandDraft>(() => band ?? emptyDraft);
  const [submitted, setSubmitted] = useState(false);
  const validation = validateGradeBandDraft(draft);
  const errors = submitted && !validation.ok ? validation.errors : {};
  const fieldError = (field: keyof GradeBandDraft) => {
    const code = errors[field];
    return code ? t(gradeBandFieldErrorKey(code)) : undefined;
  };
  const update = (changes: Partial<GradeBandDraft>) => setDraft((current) => ({ ...current, ...changes }));
  const formError = saveBand.error
    ? toErrorCode(saveBand.error) === "CONFLICT"
      ? t("gradeBandForm.error.taken")
      : errorMessage(toErrorCode(saveBand.error))
    : undefined;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (validation.ok) {
      saveBand.mutate(validation.body, {
        onSuccess: () => {
          setSubmitted(false);
          if (!band) {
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
          label={t("gradeBandForm.name")}
          autoComplete="off"
          value={draft.name}
          onChange={(name) => update({ name })}
          error={fieldError("name")}
          required
        />
        <TextField
          label={t("gradeBandForm.hex")}
          type="color"
          value={draft.hex}
          onChange={(hex) => update({ hex })}
          error={fieldError("hex")}
          required
        />
        <SelectField
          label={t("gradeBandForm.gradeFrom")}
          placeholder={t("routeForm.gradePlaceholder")}
          value={draft.gradeFrom}
          onChange={(gradeFrom) => update({ gradeFrom })}
          options={gradeOptions}
          error={fieldError("gradeFrom")}
          required
        />
        <SelectField
          label={t("gradeBandForm.gradeTo")}
          placeholder={t("routeForm.gradePlaceholder")}
          value={draft.gradeTo}
          onChange={(gradeTo) => update({ gradeTo })}
          options={gradeOptions}
          error={fieldError("gradeTo")}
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
        <Button type="submit" pending={saveBand.isPending}>
          {band ? t("gradeBandForm.save") : t("gradeBandForm.add")}
        </Button>
      </div>
    </form>
  );
};
