import type { Month } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useSetMonthPaid } from "../../api/subscriptions";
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

// Asks first: a paid month leaves the list. It can be undone in the monthly payments.
export const MarkPaidDialog = ({ memberId, name, month, amount, onClose }: MarkPaidDialogProps) => {
  const { errorMessage, t } = useMessages();
  const markPaid = useSetMonthPaid();
  return (
    <ConfirmDialog
      open
      title={t("overdue.markPaid.title", { name })}
      message={t("overdue.markPaid.text", { month: formatMonth(month), price: formatMoney(amount) })}
      confirmLabel={t("overdue.markPaid")}
      pendingLabel={t("overdue.markPaid.saving")}
      pending={markPaid.isPending}
      error={markPaid.error ? errorMessage(toErrorCode(markPaid.error)) : undefined}
      onConfirm={() => markPaid.mutate({ memberId, month, paid: true }, { onSuccess: onClose })}
      onCancel={onClose}
    />
  );
};
