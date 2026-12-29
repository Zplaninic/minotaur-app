import type { DiscountResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useAbility } from "../../api/auth";
import { useDiscounts } from "../../api/discounts";
import { Button } from "../../components/Button";
import { TableSkeleton } from "../../components/TableSkeleton";
import { formatPercent } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./SubscriptionsTable.module.css";

type DiscountsTableProps = {
  onEdit: (discount: DiscountResponse) => void;
};

export const DiscountsTable = ({ onEdit }: DiscountsTableProps) => {
  const { errorMessage, t } = useMessages();
  const discounts = useDiscounts();
  const canEdit = useAbility().can("update", "Subscription");

  if (discounts.isPending) {
    return <TableSkeleton label={t("discounts.loading")} columns={canEdit ? 3 : 2} rows={2} />;
  }
  if (discounts.isError) {
    return (
      <div className={styles.state} role="alert">
        <p>{errorMessage(toErrorCode(discounts.error))}</p>
        <div>
          <Button variant="secondary" onClick={() => void discounts.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      </div>
    );
  }
  if (discounts.data.items.length === 0) {
    return <p className={styles.state}>{t("discounts.empty")}</p>;
  }

  return (
    <div className={styles.scroll}>
      <table className={styles.table} data-stacked>
        <caption className={styles.caption}>{t("discounts.table.caption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("discounts.table.name")}</th>
            <th scope="col" className={styles.number}>
              {t("discounts.table.percent")}
            </th>
            {canEdit ? <th scope="col">{t("discounts.table.actions")}</th> : null}
          </tr>
        </thead>
        <tbody>
          {discounts.data.items.map((discount) => (
            <tr key={discount.id}>
              <th scope="row">{discount.name}</th>
              <td className={styles.number} data-label={t("discounts.table.percent")}>
                {formatPercent(discount.percent / 100)}
              </td>
              {canEdit ? (
                <td className={styles.actions} data-aside>
                  <Button
                    variant="secondary"
                    onClick={() => onEdit(discount)}
                    aria-label={t("discounts.editLabel", { name: discount.name })}
                  >
                    {t("discounts.edit")}
                  </Button>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
