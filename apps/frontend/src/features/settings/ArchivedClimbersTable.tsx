import type { ArchivedClimberResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useArchivedClimbers } from "../../api/climbers";
import { Button } from "../../components/Button";
import { EmailText } from "../../components/EmailText";
import { TableSkeleton } from "../../components/TableSkeleton";
import { formatDateTime, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./TeamTable.module.css";

type ArchivedClimbersTableProps = {
  onErase: (climber: ArchivedClimberResponse) => void;
};

// Climbers whose account was removed and who still have their personal data.
export const ArchivedClimbersTable = ({ onErase }: ArchivedClimbersTableProps) => {
  const { errorMessage, t } = useMessages();
  const climbers = useArchivedClimbers();

  if (climbers.isPending) {
    return <TableSkeleton label={t("archivedClimbers.loading")} columns={4} rows={2} />;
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
    return <p className={styles.state}>{t("archivedClimbers.empty")}</p>;
  }

  return (
    <div className={styles.scroll}>
      <table className={styles.table} data-stacked>
        <caption className={styles.caption}>{t("archivedClimbers.table.caption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("climbers.table.name")}</th>
            <th scope="col">{t("climbers.table.email")}</th>
            <th scope="col">{t("archivedClimbers.table.removed")}</th>
            <th scope="col">{t("archivedMembers.table.erase")}</th>
          </tr>
        </thead>
        <tbody>
          {climbers.data.items.map((climber) => (
            <tr key={climber.id}>
              <th scope="row">{formatPersonName(climber)}</th>
              <td data-label={t("climbers.table.email")}>
                <EmailText email={climber.email} />
              </td>
              <td data-label={t("archivedClimbers.table.removed")}>{formatDateTime(climber.archivedAt)}</td>
              <td data-label={t("archivedMembers.table.erase")}>
                <Button
                  variant="secondary"
                  onClick={() => onErase(climber)}
                  aria-label={t("archivedMembers.eraseLabel", { name: formatPersonName(climber) })}
                >
                  {t("archivedMembers.erase")}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
