import type { ClimberResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useClimbers } from "../../api/climbers";
import { Button } from "../../components/Button";
import { EmailText } from "../../components/EmailText";
import { TableSkeleton } from "../../components/TableSkeleton";
import { formatDateTime, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./TeamTable.module.css";

type ClimbersTableProps = {
  onManage: (climber: ClimberResponse) => void;
};

// The climbers who signed up, and the club member each one is linked to.
export const ClimbersTable = ({ onManage }: ClimbersTableProps) => {
  const { errorMessage, t } = useMessages();
  const climbers = useClimbers();

  if (climbers.isPending) {
    return <TableSkeleton label={t("climbers.loading")} columns={5} rows={3} />;
  }
  if (climbers.isError) {
    return (
      <div className={styles.state} role="alert">
        <p>{errorMessage(toErrorCode(climbers.error))}</p>
        <div>
          <Button variant="secondary" onClick={() => void climbers.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      </div>
    );
  }
  if (climbers.data.items.length === 0) {
    return <p className={styles.state}>{t("climbers.empty")}</p>;
  }

  return (
    <div className={styles.scroll}>
      <table className={styles.table} data-stacked>
        <caption className={styles.caption}>{t("climbers.table.caption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("climbers.table.name")}</th>
            <th scope="col">{t("climbers.table.email")}</th>
            <th scope="col">{t("climbers.table.member")}</th>
            <th scope="col">{t("climbers.table.signedUp")}</th>
            <th scope="col">{t("climbers.table.actions")}</th>
          </tr>
        </thead>
        <tbody>
          {climbers.data.items.map((climber) => (
            <tr key={climber.id}>
              <th scope="row">{formatPersonName(climber)}</th>
              <td data-label={t("climbers.table.email")}><EmailText email={climber.email} /></td>
              <td data-label={t("climbers.table.member")}>
                {climber.member ? (
                  formatPersonName(climber.member)
                ) : climber.suggestedMembers.length > 0 ? (
                  <span className={styles.you}>{t("climbers.suggested")}</span>
                ) : (
                  t("climbers.notLinked")
                )}
              </td>
              <td data-label={t("climbers.table.signedUp")}>{formatDateTime(climber.createdAt)}</td>
              <td className={styles.actions} data-aside>
                <Button
                  variant="secondary"
                  onClick={() => onManage(climber)}
                  aria-label={t("climbers.manageLabel", { name: formatPersonName(climber) })}
                >
                  {t("climbers.manage")}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
