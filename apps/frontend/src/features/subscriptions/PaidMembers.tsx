import type { Month, SubscriptionSummaryResponse } from "@repo/shared";
import { formatMoney, formatMonth, formatNumber, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./PaymentSummary.module.css";
import { UndoPaymentButton } from "./UndoPaymentButton";

type PaidMembersProps = {
  month: Month;
  members: SubscriptionSummaryResponse["paidMembers"];
  canUndo: boolean;
};

// Who paid the month in full, closed at first: the list is long and mostly
// needed to undo a mistake.
export const PaidMembers = ({ month, members, canUndo }: PaidMembersProps) => {
  const { t } = useMessages();
  if (members.length === 0) {
    return null;
  }
  return (
    <details className={styles.details}>
      <summary>{t("paidMembers.title", { count: formatNumber(members.length) })}</summary>
      <div className={styles.scroll}>
        <table className={styles.table} data-stacked>
          <caption className={styles.caption}>{t("paidMembers.caption", { month: formatMonth(month) })}</caption>
          <thead>
            <tr>
              <th scope="col">{t("payments.unpaidMembers.name")}</th>
              <th scope="col">{t("payments.table.subscription")}</th>
              <th scope="col" className={styles.number}>
                {t("payments.table.collected")}
              </th>
              {canUndo ? <th scope="col">{t("payments.actions")}</th> : null}
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.id} className={styles.owing}>
                <th scope="row">{formatPersonName(member)}</th>
                <td data-label={t("payments.table.subscription")}>{member.subscription.name}</td>
                <td className={styles.number} data-label={t("payments.table.collected")}>
                  {formatMoney(member.paidAmount)}
                </td>
                {canUndo ? (
                  <td data-label={t("payments.actions")}>
                    <UndoPaymentButton
                      memberId={member.id}
                      name={formatPersonName(member)}
                      month={month}
                      paidAmount={member.paidAmount}
                    />
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
};
