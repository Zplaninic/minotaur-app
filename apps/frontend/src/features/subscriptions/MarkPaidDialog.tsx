import type { Month } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useMarkMonthPaid } from "../../api/subscriptions";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { formatMoney, formatMonth } from "../../lib/format";
import { useMessages } from "../../lib/messages";

type MarkPaidDialogProps = {
  memberId: string;
  name: string;
  month: Month;
  amount: number;
  onClose: () => void;
};

// Asks first: a paid month leaves the list, and an archived group has no sheet to undo it on.
export const MarkPaidDialog = ({ memberId, name, month, amount, onClose }: MarkPaidDialogProps) => {
  const { errorMessage, t } = useMessages();
  const markPaid = useMarkMonthPaid();
  return (
    <ConfirmDialog
      open
      title={t("overdue.markPaid.title", { name })}
      message={t("overdue.markPaid.text", { month: formatMonth(month), price: formatMoney(amount) })}
      confirmLabel={t("overdue.markPaid")}
      pendingLabel={t("overdue.markPaid.saving")}
      pending={markPaid.isPending}
      error={markPaid.error ? errorMessage(toErrorCode(markPaid.error)) : undefined}
      onConfirm={() => markPaid.mutate({ memberId, month }, { onSuccess: onClose })}
      onCancel={onClose}
    />
  );
};
