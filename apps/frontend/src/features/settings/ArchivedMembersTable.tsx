import type { ArchivedMemberResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useArchivedMembers } from "../../api/members";
import { Button } from "../../components/Button";
import { TableSkeleton } from "../../components/TableSkeleton";
import { formatDateTime, formatMoney, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./TeamTable.module.css";

type ArchivedMembersTableProps = {
  onErase: (member: ArchivedMemberResponse) => void;
};

// Archived members who still have their personal data. Those who owe money or
// can log in say so instead of offering to erase it.
export const ArchivedMembersTable = ({ onErase }: ArchivedMembersTableProps) => {
  const { errorMessage, t } = useMessages();
  const members = useArchivedMembers();

  if (members.isPending) {
    return <TableSkeleton label={t("archivedMembers.loading")} columns={3} rows={3} />;
  }
  if (members.isError) {
    return (
      <div className={styles.state} role="alert">
        <p>{errorMessage(toErrorCode(members.error))}</p>
        <div>
          <Button variant="secondary" onClick={() => void members.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      </div>
    );
  }
  if (members.data.items.length === 0) {
    return <p className={styles.state}>{t("archivedMembers.empty")}</p>;
  }

  return (
    <div className={styles.scroll}>
      <table className={styles.table} data-stacked>
        <caption className={styles.caption}>{t("archivedMembers.table.caption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("archivedMembers.table.name")}</th>
            <th scope="col">{t("archivedMembers.table.archived")}</th>
            <th scope="col">{t("archivedMembers.table.erase")}</th>
          </tr>
        </thead>
        <tbody>
          {members.data.items.map((member) => (
            <tr key={member.id}>
              <th scope="row">{formatPersonName(member)}</th>
              <td data-label={t("archivedMembers.table.archived")}>{formatDateTime(member.archivedAt)}</td>
              <td data-label={t("archivedMembers.table.erase")}>
                {member.owed > 0 ? (
                  t("archivedMembers.owes", { amount: formatMoney(member.owed) })
                ) : member.hasAccount ? (
                  t("archivedMembers.hasAccount")
                ) : (
                  <Button
                    variant="secondary"
                    onClick={() => onErase(member)}
                    aria-label={t("archivedMembers.eraseLabel", { name: formatPersonName(member) })}
                  >
                    {t("archivedMembers.erase")}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
