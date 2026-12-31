import type { MemberHistoryMonth } from "@repo/shared";
import { Link } from "@tanstack/react-router";
import { formatMoney, formatMonth, formatNumber, formatPercent } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { groupName } from "../groups/groupName";
import styles from "./MemberMonthsTable.module.css";

type MemberMonthsTableProps = {
  months: readonly MemberHistoryMonth[];
};

// One row per month the member was on a roster, newest first.
export const MemberMonthsTable = ({ months }: MemberMonthsTableProps) => {
  const { t } = useMessages();

  if (months.length === 0) {
    return <p className={styles.state}>{t("member.months.empty")}</p>;
  }

  return (
    <div className={styles.scroll}>
      <table className={styles.table} data-stacked>
        <caption className={styles.caption}>{t("member.months.caption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("member.months.month")}</th>
            <th scope="col">{t("member.months.attendance")}</th>
            <th scope="col">{t("member.months.subscription")}</th>
            <th scope="col">{t("member.months.payment")}</th>
            <th scope="col">{t("member.months.comment")}</th>
          </tr>
        </thead>
        <tbody>
          {months.map(({ month, groups, subscription, paid, paidAmount, waived, waivedReason, comment }) => (
            <tr key={month}>
              <th scope="row">{formatMonth(month)}</th>
              <td data-label={t("member.months.attendance")} data-empty={groups.length === 0 || undefined}>
                {groups.length === 0 ? t("common.empty") : null}
                <ul className={styles.groups}>
                  {groups.map(({ group, sessions, attended }) => (
                    <li key={group.id}>
                      {group.archived ? (
                        groupName(group, t)
                      ) : (
                        <Link to="/groups/$groupId/attendance" params={{ groupId: group.id }} search={{ month }}>
                          {groupName(group, t)}
                        </Link>
                      )}
                      <span className={styles.secondary}>
                        {t("member.months.attended", {
                          attended: formatNumber(attended),
                          sessions: formatNumber(sessions),
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              </td>
              <td data-label={t("member.months.subscription")} data-empty={subscription === null || undefined}>
                {subscription ? (
                  <>
                    {subscription.name}
                    <span className={styles.secondary}>
                      {subscription.days === null
                        ? formatMoney(subscription.amount)
                        : t("attendance.dailyAmount", {
                            days: formatNumber(subscription.days),
                            amount: formatMoney(subscription.amount),
                          })}
                    </span>
                    {subscription.discountPercent ? (
                      <span className={styles.secondary}>
                        {t("attendance.discount", { percent: formatPercent(subscription.discountPercent / 100) })}
                      </span>
                    ) : null}
                  </>
                ) : (
                  t("common.empty")
                )}
              </td>
              <td
                className={styles.nowrap}
                data-label={t("member.months.payment")}
                data-empty={subscription === null || undefined}
              >
                {subscription !== null && waived ? (
                  <>
                    {t("member.months.waived")}
                    {waivedReason ? <span className={styles.secondary}>{waivedReason}</span> : null}
                  </>
                ) : subscription !== null && paid ? (
                  <>
                    {t("member.months.paid")}
                    {/* Fixed when it was paid, so it can differ from what the month costs now. */}
                    {paidAmount !== null && paidAmount !== subscription.amount ? (
                      <span className={styles.secondary}>{formatMoney(paidAmount)}</span>
                    ) : null}
                  </>
                ) : subscription === null || subscription.days === 0 ? (
                  // Nothing to pay: no subscription, or a daily one without a day.
                  t("common.empty")
                ) : (
                  <span className={styles.unpaid}>
                    {paidAmount === null
                      ? t("member.months.notPaid")
                      : t("payment.partlyPaid", {
                          paid: formatMoney(paidAmount),
                          total: formatMoney(subscription.amount),
                        })}
                  </span>
                )}
              </td>
              <td data-label={t("member.months.comment")} data-empty={!comment || undefined}>
                {comment ?? t("common.empty")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
