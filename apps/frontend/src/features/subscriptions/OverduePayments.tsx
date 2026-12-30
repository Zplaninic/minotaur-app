import type { Month } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useAbility } from "../../api/auth";
import { useOverduePayments } from "../../api/subscriptions";
import { Button } from "../../components/Button";
import { formatMoney, formatMonth, formatNumber, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { MarkPaidDialog } from "./MarkPaidDialog";
import { WaiveMonthButton } from "./WaiveMonthButton";
import styles from "./PaymentSummary.module.css";
import { TableSkeleton } from "../../components/TableSkeleton";

// Members who had a subscription in a past month and did not pay for it.
export const OverduePayments = () => {
  const { errorMessage, t } = useMessages();
  const overdue = useOverduePayments();
  const canMarkPaid = useAbility().can("update", "Subscription");
  const [marking, setMarking] = useState<{ memberId: string; name: string; month: Month; amount: number }>();

  const body = () => {
    if (overdue.isPending) {
      return <TableSkeleton label={t("overdue.loading")} columns={3} rows={4} />;
    }
    if (overdue.isError) {
      return (
        <div className={styles.state} role="alert">
          <p>{errorMessage(toErrorCode(overdue.error))}</p>
          <div>
            <Button variant="secondary" onClick={() => void overdue.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        </div>
      );
    }
    if (overdue.data.items.length === 0) {
      return <p className={styles.state}>{t("overdue.empty")}</p>;
    }
    return (
      <>
        <p className={styles.owed}>{t("overdue.total", { total: formatMoney(overdue.data.total) })}</p>
        <div className={styles.scroll}>
          <table className={styles.table} data-stacked>
            <caption className={styles.caption}>{t("overdue.table.caption")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("overdue.table.name")}</th>
                <th scope="col">{t("overdue.table.months")}</th>
                <th scope="col" className={styles.number}>
                  {t("overdue.table.total")}
                </th>
              </tr>
            </thead>
            <tbody>
              {overdue.data.items.map((member) => (
                <tr key={member.id} className={styles.owing}>
                  <th scope="row">
                    {formatPersonName(member)}
                    {member.archived ? <span className={styles.secondary}>{t("overdue.archived")}</span> : null}
                  </th>
                  <td data-label={t("overdue.table.months")}>
                    <ul className={styles.months}>
                      {member.months.map((entry) => (
                        <li key={entry.month} className={styles.month}>
                          <span>
                            {t(entry.days === null ? "overdue.month" : "overdue.monthDaily", {
                              month: formatMonth(entry.month),
                              subscription: entry.subscription.name,
                              price: formatMoney(entry.amount),
                              days: formatNumber(entry.days ?? 0),
                            })}
                            {entry.paidAmount === null ? null : (
                              <span className={styles.secondary}>
                                {t("payment.partlyPaid", {
                                  paid: formatMoney(entry.paidAmount),
                                  total: formatMoney(entry.paidAmount + entry.amount),
                                })}
                              </span>
                            )}
                          </span>
                          {canMarkPaid ? (
                            <Button
                              variant="quiet"
                              aria-label={t("overdue.markPaid.label", {
                                name: formatPersonName(member),
                                month: formatMonth(entry.month),
                              })}
                              onClick={() =>
                                setMarking({
                                  memberId: member.id,
                                  name: formatPersonName(member),
                                  month: entry.month,
                                  amount: entry.amount,
                                })
                              }
                            >
                              {t("overdue.markPaid")}
                            </Button>
                          ) : null}
                          {canMarkPaid ? (
                            <WaiveMonthButton memberId={member.id} name={formatPersonName(member)} month={entry.month} />
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className={styles.number} data-aside>{formatMoney(member.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  return (
    <section className={styles.section} aria-labelledby="overdue-title">
      <h2 id="overdue-title">{t("overdue.title")}</h2>
      {body()}
      {marking ? <MarkPaidDialog {...marking} onClose={() => setMarking(undefined)} /> : null}
    </section>
  );
};
