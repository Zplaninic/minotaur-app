import { signupLink, toErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useJoinCode, useResetJoinCode } from "../../api/org";
import { Button } from "../../components/Button";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { LoadingState } from "../../components/LoadingState";
import { TextField } from "../../components/TextField";
import { useMessages } from "../../lib/messages";
import styles from "./TeamForm.module.css";

type CopyState = "idle" | "copied" | "failed";

// The link climbers sign up with, to copy or replace.
export const SignupLink = () => {
  const { errorMessage, t } = useMessages();
  const joinCode = useJoinCode();
  const reset = useResetJoinCode();
  const [copy, setCopy] = useState<CopyState>("idle");
  const [confirming, setConfirming] = useState(false);
  const closeConfirm = () => {
    setConfirming(false);
    reset.reset();
  };

  if (joinCode.isPending) {
    return <LoadingState label={t("signupLink.loading")} />;
  }
  if (joinCode.isError) {
    return (
      <div className={styles.formError} role="alert">
        <p>{errorMessage(toErrorCode(joinCode.error))}</p>
        <Button variant="secondary" onClick={() => void joinCode.refetch()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }

  const link = signupLink(window.location.origin, joinCode.data.joinCode);
  const onCopy = () => {
    navigator.clipboard.writeText(link).then(
      () => setCopy("copied"),
      () => setCopy("failed"),
    );
  };

  return (
    <div className={styles.form}>
      <TextField label={t("signupLink.label")} value={link} onChange={() => undefined} readOnly />
      <div className={styles.actions}>
        <Button variant="secondary" onClick={() => setConfirming(true)}>
          {t("signupLink.reset")}
        </Button>
        <Button onClick={onCopy}>{t("signupLink.copy")}</Button>
      </div>
      {/* Below the buttons, so they do not move when it appears. */}
      {copy === "copied" ? <output>{t("signupLink.copied")}</output> : null}
      {copy === "failed" ? <p role="alert">{t("signupLink.copyFailed")}</p> : null}
      <ConfirmDialog
        open={confirming}
        title={t("signupLink.resetConfirmTitle")}
        message={t("signupLink.resetConfirmText")}
        confirmLabel={t("signupLink.reset")}
        pendingLabel={t("signupLink.resetting")}
        pending={reset.isPending}
        error={reset.error ? errorMessage(toErrorCode(reset.error)) : undefined}
        onConfirm={() =>
          reset.mutate(undefined, {
            onSuccess: () => {
              setCopy("idle");
              closeConfirm();
            },
          })
        }
        onCancel={closeConfirm}
      />
    </div>
  );
};
