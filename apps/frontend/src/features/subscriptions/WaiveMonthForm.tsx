import { MAX_WAIVED_REASON_LENGTH, type Month } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useSetMonthWaived } from "../../api/subscriptions";
import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { formatMonth } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "../members/MemberDiscountForm.module.css";

type WaiveMonthFormProps = {
  memberId: string;
  month: Month;
  onClose: () => void;
};

// Lets a member off paying one month, with an optional reason.
export const WaiveMonthForm = ({ memberId, month, onClose }: WaiveMonthFormProps) => {
  const { errorMessage, t } = useMessages();
  const save = useSetMonthWaived();
  const [reason, setReason] = useState("");

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save.mutate({ memberId, month, waived: true, reason }, { onSuccess: onClose });
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <p>{t("waive.text", { month: formatMonth(month) })}</p>
      <TextField
        label={t("waive.reason")}
        value={reason}
        onChange={setReason}
        maxLength={MAX_WAIVED_REASON_LENGTH}
        optional
      />
      {save.error ? (
        <p role="alert" className={styles.formError}>
          {errorMessage(toErrorCode(save.error))}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" pending={save.isPending}>
          {save.isPending ? t("waive.saving") : t("waive.submit")}
        </Button>
      </div>
    </form>
  );
};
