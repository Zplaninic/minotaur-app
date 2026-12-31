import type { AttendanceMemberResponse, Month } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useSetMonthPaid } from "../../api/attendance";
import { formatMoney, formatMonth, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./AttendanceCheckbox.module.css";
import selectStyles from "./MonthSubscriptionSelect.module.css";

type MonthPaidCheckboxProps = {
  groupId: string;
  month: Month;
  member: AttendanceMemberResponse;
  disabled: boolean;
  // "cell" shows only the box; "row" shows "Paid" next to it.
  layout: "cell" | "row";
};

// Whether the member paid for the month, the same in all their groups.
// Unticked again when the month comes to cost more than was paid; ticking it then
// settles the rest. Saves as soon as it changes. Only a month with a subscription can be paid,
// and not one an admin waived.
export const MonthPaidCheckbox = ({ groupId, month, member, disabled, layout }: MonthPaidCheckboxProps) => {
  const { errorMessage, t } = useMessages();
  const setPaid = useSetMonthPaid(groupId, month, member.id);
  // While saving, show the value being saved rather than jumping back.
  const checked = setPaid.isPending ? setPaid.variables : member.paid;

  if (member.waived) {
    return <span>{t("attendance.waived")}</span>;
  }
  return (
    <div>
      <label className={styles[layout]}>
        <input
          type="checkbox"
          className={styles.box}
          checked={checked}
          disabled={disabled || setPaid.isPending || (member.subscription === null && !member.paid)}
          aria-label={t("attendance.paidLabel", { name: formatPersonName(member), month: formatMonth(month) })}
          onChange={(event) => setPaid.mutate(event.target.checked)}
        />
        {layout === "row" ? t("attendance.paid") : null}
      </label>
      {!member.paid && member.paidAmount !== null && member.subscription ? (
        <p className={selectStyles.discount}>
          {t("payment.partlyPaid", {
            paid: formatMoney(member.paidAmount),
            total: formatMoney(member.subscription.amount),
          })}
        </p>
      ) : null}
      {setPaid.error ? (
        <p role="alert" className={selectStyles.error}>
          {errorMessage(toErrorCode(setPaid.error))}
        </p>
      ) : null}
    </div>
  );
};
