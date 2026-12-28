import type { GroupMemberResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useAbility } from "../../api/auth";
import { useGroupMembers, useRemoveGroupMember } from "../../api/groups";
import { Button } from "../../components/Button";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { EmailText } from "../../components/EmailText";
import { GuardianList } from "../../components/GuardianList";
import { formatCalendarDate, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { NewBadge } from "../../components/NewBadge";
import styles from "./GroupMembersTable.module.css";
import { TableSkeleton } from "../../components/TableSkeleton";

type GroupMembersTableProps = {
  groupId: string;
};

export const GroupMembersTable = ({ groupId }: GroupMembersTableProps) => {
  const { errorMessage, t } = useMessages();
  const ability = useAbility();
  const members = useGroupMembers(groupId);
  const removeMember = useRemoveGroupMember(groupId);
  const canChange = ability.can("update", "Group");
  const [removing, setRemoving] = useState<GroupMemberResponse | undefined>();
  const closeConfirm = () => {
    setRemoving(undefined);
    removeMember.reset();
  };

  if (members.isPending) {
    return <TableSkeleton label={t("groupMembers.loading")} columns={canChange ? 6 : 5} />;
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
    return <p className={styles.state}>{t("groupMembers.empty")}</p>;
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.scroll}>
        <table className={styles.table} data-stacked>
          <caption className={styles.caption}>{t("groupMembers.table.caption")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("groupMembers.table.name")}</th>
              <th scope="col">{t("groupMembers.table.birthday")}</th>
              <th scope="col">{t("groupMembers.table.email")}</th>
              <th scope="col">{t("groupMembers.table.phone")}</th>
              <th scope="col">{t("groupMembers.table.guardians")}</th>
              {canChange ? <th scope="col">{t("groupMembers.table.actions")}</th> : null}
            </tr>
          </thead>
          <tbody>
            {members.data.items.map((member) => (
              <tr key={member.id}>
                <th scope="row">
                  {formatPersonName(member)}
                  {member.isNew ? (
                    <>
                      {" "}
                      <NewBadge />
                    </>
                  ) : null}
                </th>
                <td className={styles.nowrap} data-label={t("groupMembers.table.birthday")} data-empty={!member.birthday || undefined}>
                  {member.birthday ? formatCalendarDate(member.birthday) : t("common.empty")}
                </td>
                <td data-label={t("groupMembers.table.email")} data-empty={!member.email || undefined}>
                  {member.email ? <EmailText email={member.email} /> : t("common.empty")}
                </td>
                <td className={styles.nowrap} data-label={t("groupMembers.table.phone")} data-empty={!member.phone || undefined}>
                  {member.phone ?? t("common.empty")}
                </td>
                <td data-label={t("groupMembers.table.guardians")} data-empty={member.guardians.length === 0 || undefined}>
                  <GuardianList guardians={member.guardians} />
                </td>
                {canChange ? (
                  <td className={styles.actions} data-aside>
                    <Button
                      variant="secondary"
                      onClick={() => setRemoving(member)}
                      aria-label={t("groupMembers.removeLabel", { name: formatPersonName(member) })}
                    >
                      {t("groupMembers.remove")}
                    </Button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ConfirmDialog
        open={removing !== undefined}
        title={removing ? t("groupMembers.confirmTitle", { name: formatPersonName(removing) }) : ""}
        message={t("groupMembers.confirmText")}
        confirmLabel={t("common.remove")}
        pendingLabel={t("common.removing")}
        pending={removeMember.isPending}
        error={removeMember.error ? errorMessage(toErrorCode(removeMember.error)) : undefined}
        onConfirm={() => removing && removeMember.mutate(removing.id, { onSuccess: closeConfirm })}
        onCancel={closeConfirm}
      />
    </div>
  );
};
