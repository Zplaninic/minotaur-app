import type { DiscountResponse } from "@repo/shared";
import {
  discountToDraft,
  emptyDiscountDraft,
  toErrorCode,
  validateDiscountDraft,
  type DiscountDraft,
} from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useCreateDiscount, useUpdateDiscount } from "../../api/discounts";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { discountFieldErrorKey, useMessages } from "../../lib/messages";
import styles from "./SubscriptionForm.module.css";

type DiscountFormProps = {
  // Edits this discount; without it the form adds a new one.
  discount?: DiscountResponse;
  onCancel: () => void;
  onSaved: () => void;
};

export const DiscountForm = ({ discount, onCancel, onSaved }: DiscountFormProps) => {
  const { errorMessage, t } = useMessages();
  const createDiscount = useCreateDiscount();
  const updateDiscount = useUpdateDiscount(discount?.id ?? "");
  const save = discount ? updateDiscount : createDiscount;
  const [draft, setDraft] = useState<DiscountDraft>(() => (discount ? discountToDraft(discount) : emptyDiscountDraft));
  const [submitted, setSubmitted] = useState(false);

  const validation = validateDiscountDraft(draft);
  const errors = submitted && !validation.ok ? validation.errors : {};
  const serverCode = save.error ? toErrorCode(save.error) : undefined;
  // The name is the only unique field, so a conflict belongs next to it.
  const nameError = errors.name
    ? t(discountFieldErrorKey(errors.name))
    : serverCode === "CONFLICT"
      ? t("discountForm.error.nameTaken")
      : undefined;
  const update = (changes: Partial<DiscountDraft>) => setDraft((current) => ({ ...current, ...changes }));

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (validation.ok) {
      save.mutate(validation.body, { onSuccess: onSaved });
    }
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <TextField
        label={t("discountForm.name")}
        value={draft.name}
        onChange={(name) => update({ name })}
        error={nameError}
        autoComplete="off"
        required
      />
      <TextField
        label={t("discountForm.percent")}
        value={draft.percent}
        onChange={(percent) => update({ percent })}
        error={errors.percent ? t(discountFieldErrorKey(errors.percent)) : undefined}
        inputMode="numeric"
        autoComplete="off"
        required
      />
      {discount ? <p className={styles.hint}>{t("discountForm.editHint")}</p> : null}

      {serverCode && serverCode !== "CONFLICT" ? (
        <p role="alert" className={styles.formError}>
          {errorMessage(serverCode)}
        </p>
      ) : null}

      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" pending={save.isPending}>
          {save.isPending ? t("discountForm.submitting") : t("discountForm.submit")}
        </Button>
      </div>
    </form>
  );
};
