import type { MemberDiscountResponse } from "@repo/shared";
import {
  memberDiscountToDraft,
  toErrorCode,
  validateMemberDiscountDraft,
  type MemberDiscountDraft,
} from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useSetMemberDiscount } from "../../api/members";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { memberDiscountFieldErrorKey, useMessages } from "../../lib/messages";
import styles from "./MemberDiscountForm.module.css";

type MemberDiscountFormProps = {
  memberId: string;
  discount: MemberDiscountResponse;
  onCancel: () => void;
  onSaved: () => void;
};

export const MemberDiscountForm = ({ memberId, discount, onCancel, onSaved }: MemberDiscountFormProps) => {
  const { errorMessage, t } = useMessages();
  const save = useSetMemberDiscount(memberId);
  const [draft, setDraft] = useState<MemberDiscountDraft>(() => memberDiscountToDraft(discount));
  const [submitted, setSubmitted] = useState(false);

  const validation = validateMemberDiscountDraft(draft);
  const errors = submitted && !validation.ok ? validation.errors : {};
  const update = (changes: Partial<MemberDiscountDraft>) => setDraft((current) => ({ ...current, ...changes }));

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
        label={t("discountForm.percent")}
        value={draft.percent}
        onChange={(percent) => update({ percent })}
        error={errors.percent ? t(memberDiscountFieldErrorKey(errors.percent)) : undefined}
        inputMode="numeric"
        autoComplete="off"
      />
      <TextField
        label={t("discountForm.description")}
        value={draft.description}
        onChange={(description) => update({ description })}
        error={errors.description ? t(memberDiscountFieldErrorKey(errors.description)) : undefined}
        autoComplete="off"
        optional
      />
      <p className={styles.hint}>{t("discountForm.hint")}</p>

      {save.error ? (
        <p role="alert" className={styles.formError}>
          {errorMessage(toErrorCode(save.error))}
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
