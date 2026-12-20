import { MIN_PASSWORD_LENGTH } from "@repo/shared";
import {
  emptyPasswordChangeDraft,
  toErrorCode,
  validatePasswordChange,
  type PasswordChangeDraft,
  type PasswordChangeFieldError,
} from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useChangePassword } from "../../api/auth";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { type MessageKey, useMessages } from "../../lib/messages";
import styles from "./ChangePasswordForm.module.css";

const fieldErrorKeys: Record<PasswordChangeFieldError, MessageKey> = {
  currentPassword: "passwordForm.error.currentPassword",
  newPassword: "passwordForm.error.newPassword",
  mismatch: "passwordForm.error.mismatch",
};

// The logged-in member's own password. They stay logged in here.
export const ChangePasswordForm = () => {
  const { errorMessage, t } = useMessages();
  const changePassword = useChangePassword();
  const [draft, setDraft] = useState<PasswordChangeDraft>(emptyPasswordChangeDraft);
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const validation = validatePasswordChange(draft);
  const fieldError = (field: keyof PasswordChangeDraft): string | undefined => {
    const code = submitted && !validation.ok ? validation.errors[field] : undefined;
    return code ? t(fieldErrorKeys[code]) : undefined;
  };

  // The form checks every field first, so the only validation error the
  // server can still answer is a wrong current password.
  const serverCode = changePassword.error ? toErrorCode(changePassword.error) : undefined;
  const wrongCurrent = serverCode === "VALIDATION_ERROR";
  const formError =
    serverCode === "RATE_LIMITED"
      ? t("passwordForm.error.rateLimited")
      : serverCode && !wrongCurrent
        ? errorMessage(serverCode)
        : undefined;

  const setField = (field: keyof PasswordChangeDraft) => (value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    if (changePassword.isError || changePassword.isSuccess) {
      changePassword.reset();
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (validation.ok) {
      changePassword.mutate(validation.body, {
        onSuccess: () => {
          setDraft(emptyPasswordChangeDraft);
          setSubmitted(false);
        },
      });
    }
  };

  const passwordType = showPasswords ? "text" : "password";

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <h2>{t("passwordForm.title")}</h2>
      <p className={styles.hint}>{t("passwordForm.hint")}</p>
      <TextField
        label={t("passwordForm.current")}
        type={passwordType}
        value={draft.currentPassword}
        onChange={setField("currentPassword")}
        error={wrongCurrent ? t("passwordForm.error.wrongCurrent") : fieldError("currentPassword")}
        autoComplete="current-password"
        required
      />
      <TextField
        label={t("passwordForm.new", { min: MIN_PASSWORD_LENGTH })}
        type={passwordType}
        value={draft.newPassword}
        onChange={setField("newPassword")}
        error={fieldError("newPassword")}
        autoComplete="new-password"
        required
      />
      <TextField
        label={t("passwordForm.again")}
        type={passwordType}
        value={draft.newPasswordAgain}
        onChange={setField("newPasswordAgain")}
        error={fieldError("newPasswordAgain")}
        autoComplete="new-password"
        required
      />
      <label className={styles.toggle}>
        <input type="checkbox" checked={showPasswords} onChange={(event) => setShowPasswords(event.target.checked)} />
        {t("passwordForm.show")}
      </label>
      {formError ? (
        <p role="alert" className={styles.formError}>
          {formError}
        </p>
      ) : null}
      <div className={styles.actions}>
        {changePassword.isSuccess ? <output>{t("passwordForm.done")}</output> : null}
        <Button type="submit" pending={changePassword.isPending}>
          {changePassword.isPending ? t("passwordForm.submitting") : t("passwordForm.submit")}
        </Button>
      </div>
    </form>
  );
};
