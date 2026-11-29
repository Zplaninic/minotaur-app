import type { MemberHistoryMonth } from "@repo/shared";
import { Link } from "@tanstack/react-router";
import { formatMoney, formatMonth, formatNumber } from "../../lib/format";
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
      <table className={styles.table}>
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
          {months.map(({ month, groups, subscription, paid, comment }) => (
            <tr key={month}>
              <th scope="row">{formatMonth(month)}</th>
              <td>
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
              <td>
                {subscription ? (
                  <>
                    {subscription.name}
                    <span className={styles.secondary}>{formatMoney(subscription.price)}</span>
                  </>
                ) : (
                  t("common.empty")
                )}
              </td>
              <td className={styles.nowrap}>
                {subscription === null ? (
                  t("common.empty")
                ) : paid ? (
                  t("member.months.paid")
                ) : (
                  <span className={styles.unpaid}>{t("member.months.notPaid")}</span>
                )}
              </td>
              <td>{comment ?? t("common.empty")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
