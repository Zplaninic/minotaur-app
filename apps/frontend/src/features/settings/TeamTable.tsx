import type { TeamMemberResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useMe } from "../../api/auth";
import { useTeam } from "../../api/team";
import { Button } from "../../components/Button";
import { EmailText } from "../../components/EmailText";
import { TableSkeleton } from "../../components/TableSkeleton";
import { formatPersonName } from "../../lib/format";
import { teamRoleKey, useMessages } from "../../lib/messages";
import styles from "./TeamTable.module.css";

type TeamTableProps = {
  onManage: (member: TeamMemberResponse) => void;
};

// The trainers and admins, with their role.
export const TeamTable = ({ onManage }: TeamTableProps) => {
  const { errorMessage, t } = useMessages();
  const team = useTeam();
  const me = useMe();

  if (team.isPending) {
    return <TableSkeleton label={t("team.loading")} columns={4} rows={3} />;
  }
  if (team.isError) {
    return (
      <div className={styles.state} role="alert">
        <p>{errorMessage(toErrorCode(team.error))}</p>
        <div>
          <Button variant="secondary" onClick={() => void team.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      </div>
    );
  }
  if (team.data.items.length === 0) {
    return <p className={styles.state}>{t("team.empty")}</p>;
  }

  return (
    <div className={styles.scroll}>
      <table className={styles.table} data-stacked>
        <caption className={styles.caption}>{t("team.table.caption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("team.table.name")}</th>
            <th scope="col">{t("team.table.email")}</th>
            <th scope="col">{t("team.table.role")}</th>
            <th scope="col">{t("team.table.actions")}</th>
          </tr>
        </thead>
        <tbody>
          {team.data.items.map((member) => (
            <tr key={member.id}>
              <th scope="row">
                {formatPersonName(member)}
                {member.id === me.data?.userId ? <span className={styles.you}>{t("team.you")}</span> : null}
              </th>
              <td data-label={t("team.table.email")}><EmailText email={member.email} /></td>
              <td data-label={t("team.table.role")}>{t(teamRoleKey(member.role))}</td>
              <td className={styles.actions} data-aside>
                <Button
                  variant="secondary"
                  onClick={() => onManage(member)}
                  aria-label={t("team.manageLabel", { name: formatPersonName(member) })}
                >
                  {t("team.manage")}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
