import type { Month, SubscriptionSummaryResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useSetMonthWaived } from "../../api/subscriptions";
import { Button } from "../../components/Button";
import { formatMonth, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./PaymentSummary.module.css";

type WaivedMembersProps = {
  month: Month;
  members: SubscriptionSummaryResponse["waivedMembers"];
  canUndo: boolean;
};

// Who need not pay the month, and why. Undoing makes the month owed again.
export const WaivedMembers = ({ month, members, canUndo }: WaivedMembersProps) => {
  const { errorMessage, t } = useMessages();
  const undo = useSetMonthWaived();

  if (members.length === 0) {
    return null;
  }
  return (
    <>
      <h3>{t("waived.title")}</h3>
      {undo.error ? <p role="alert">{errorMessage(toErrorCode(undo.error))}</p> : null}
      <div className={styles.scroll}>
        <table className={styles.table} data-stacked>
          <caption className={styles.caption}>{t("waived.caption", { month: formatMonth(month) })}</caption>
          <thead>
            <tr>
              <th scope="col">{t("payments.unpaidMembers.name")}</th>
              <th scope="col">{t("payments.table.subscription")}</th>
              <th scope="col">{t("waive.reason")}</th>
              {canUndo ? <th scope="col">{t("payments.actions")}</th> : null}
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.id} className={styles.owing}>
                <th scope="row">{formatPersonName(member)}</th>
                <td data-label={t("payments.table.subscription")}>{member.subscription.name}</td>
                <td data-label={t("waive.reason")} data-empty={member.reason === null || undefined}>
                  {member.reason ?? t("common.empty")}
                </td>
                {canUndo ? (
                  <td data-label={t("payments.actions")}>
                    <Button
                      variant="quiet"
                      disabled={undo.isPending}
                      aria-label={t("waived.undoLabel", { name: formatPersonName(member), month: formatMonth(month) })}
                      onClick={() => undo.mutate({ memberId: member.id, month, waived: false, reason: null })}
                    >
                      {t("waived.undo")}
                    </Button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
};
