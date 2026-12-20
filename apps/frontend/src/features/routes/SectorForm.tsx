import type { SectorResponse } from "@repo/shared";
import { toErrorCode, validateSectorDraft } from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useSaveSector } from "../../api/sectors";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { useMessages } from "../../lib/messages";
import styles from "./RouteForm.module.css";

type SectorFormProps = {
  // The sector to rename; without one the form adds a sector.
  sector?: SectorResponse | undefined;
  onCancel?: () => void;
  onSaved?: () => void;
};

export const SectorForm = ({ sector, onCancel, onSaved }: SectorFormProps) => {
  const { errorMessage, t } = useMessages();
  const saveSector = useSaveSector(sector?.id);
  const [name, setName] = useState(sector?.name ?? "");
  const [submitted, setSubmitted] = useState(false);
  const validation = validateSectorDraft(name);
  const nameError = submitted && !validation.ok ? t("sectorForm.error.name") : undefined;
  const formError = saveSector.error
    ? toErrorCode(saveSector.error) === "CONFLICT"
      ? t("sectorForm.error.taken")
      : errorMessage(toErrorCode(saveSector.error))
    : undefined;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (validation.ok) {
      saveSector.mutate(validation.body, {
        onSuccess: () => {
          setSubmitted(false);
          if (!sector) {
            setName("");
          }
          onSaved?.();
        },
      });
    }
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <TextField
        label={t("sectorForm.name")}
        autoComplete="off"
        value={name}
        onChange={setName}
        error={nameError}
        required
      />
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
        <Button type="submit" pending={saveSector.isPending}>
          {sector ? t("sectorForm.save") : t("sectorForm.add")}
        </Button>
      </div>
    </form>
  );
};
