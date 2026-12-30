import type { Month } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useSetMonthPaid } from "../../api/subscriptions";
import { Button } from "../../components/Button";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { formatMoney, formatMonth } from "../../lib/format";
import { useMessages } from "../../lib/messages";

type UndoPaymentButtonProps = {
  memberId: string;
  name: string;
  month: Month;
  paidAmount: number;
};

// Asks first: the amount paid is forgotten, and paying again takes the price of that day.
export const UndoPaymentButton = ({ memberId, name, month, paidAmount }: UndoPaymentButtonProps) => {
  const { errorMessage, t } = useMessages();
  const undo = useSetMonthPaid();
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    undo.reset();
  };
  return (
    <>
      <Button
        variant="quiet"
        aria-label={t("undoPayment.label", { name, month: formatMonth(month) })}
        onClick={() => setOpen(true)}
      >
        {t("undoPayment.button")}
      </Button>
      <ConfirmDialog
        open={open}
        title={t("undoPayment.title", { name })}
        message={t("undoPayment.text", { month: formatMonth(month), paid: formatMoney(paidAmount) })}
        confirmLabel={t("undoPayment.button")}
        pendingLabel={t("undoPayment.saving")}
        pending={undo.isPending}
        error={undo.error ? errorMessage(toErrorCode(undo.error)) : undefined}
        onConfirm={() => undo.mutate({ memberId, month, paid: false }, { onSuccess: close })}
        onCancel={close}
      />
    </>
  );
};
