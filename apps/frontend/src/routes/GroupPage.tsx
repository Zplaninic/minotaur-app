import { toErrorCode } from "@repo/shared/client";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { useAbility } from "../api/auth";
import { useArchiveGroup, useGroup, useGroupMembers } from "../api/groups";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Dialog } from "../components/Dialog";
import { AddGroupMemberForm } from "../features/groups/AddGroupMemberForm";
import { GroupForm } from "../features/groups/GroupForm";
import { GroupMemberCount } from "../features/groups/GroupMemberCount";
import { GroupMembersTable } from "../features/groups/GroupMembersTable";
import { groupAgeRange, groupName } from "../features/groups/groupName";
import { memberCsvRows } from "../features/members/memberCsv";
import { MemberForm } from "../features/members/MemberForm";
import { downloadCsv } from "../lib/downloadCsv";
import { formatPersonName, formatTimeOfDay } from "../lib/format";
import { useMessages, weekdayKey } from "../lib/messages";
import { useToday } from "../lib/useToday";
import styles from "./GroupPage.module.css";
import { LoadingState } from "../components/LoadingState";
import { NoAccess } from "../components/NoAccess";
import { PageActions } from "../components/PageActions";

export const GroupPage = () => {
  const { errorMessage, t } = useMessages();
  const { groupId } = useParams({ from: "/app/groups/$groupId" });
  const ability = useAbility();
  const group = useGroup(groupId);
  // The same query as the members table below.
  const members = useGroupMembers(groupId);
  const today = useToday();
  const navigate = useNavigate();
  const archiveGroup = useArchiveGroup(groupId);
  const [adding, setAdding] = useState<"member" | "newMember" | undefined>();
  // A member just created from the picker, chosen when it reopens.
  const [createdMemberId, setCreatedMemberId] = useState<string | undefined>();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const close = () => {
    setAdding(undefined);
    setCreatedMemberId(undefined);
  };
  const closeEdit = () => setEditing(false);
  const closeConfirm = () => {
    setDeleting(false);
    archiveGroup.reset();
  };

  if (!ability.can("read", "Group")) {
    return <NoAccess />;
  }

  // In place, disabled, while the members load, so the button beside it does not move.
  const canExport =
    ability.can("export", "Member") && (members.isPending || (members.isSuccess && members.data.items.length > 0));

  return (
    <div className={styles.page} data-layout="wide">
      <Link to="/groups" className={styles.back}>
        {t("group.back")}
      </Link>

      {group.isPending ? <LoadingState label={t("group.loading")} variant="card" /> : null}
      {group.isError ? (
        <div className={styles.state} role="alert">
          <p>{errorMessage(toErrorCode(group.error))}</p>
          <div>
            <Button variant="secondary" onClick={() => void group.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        </div>
      ) : null}
      {group.isSuccess ? (
        <>
          <div className={styles.header}>
            <h1 className={styles.title}>{groupName(group.data, t)}</h1>
            <PageActions
              primary={
                ability.can("read", "Attendance") ? (
                  <Link to="/groups/$groupId/attendance" params={{ groupId }} search={{}} className={styles.attendance}>
                    {t("group.attendance")}
                  </Link>
                ) : null
              }
            >
              {ability.can("update", "Group") ? (
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  {t("group.edit")}
                </Button>
              ) : null}
              {ability.can("delete", "Group") ? (
                <Button variant="secondary" onClick={() => setDeleting(true)}>
                  {t("group.delete")}
                </Button>
              ) : null}
            </PageActions>
          </div>
          <dl className={styles.facts}>
            <div>
              <dt>{t("group.owner")}</dt>
              <dd>{formatPersonName(group.data.owner)}</dd>
            </div>
            <div>
              <dt>{t("group.days")}</dt>
              <dd>{group.data.days.map((day) => t(weekdayKey(day))).join(", ")}</dd>
            </div>
            <div>
              <dt>{t("group.time")}</dt>
              <dd>
                {t("groups.timeRange", {
                  from: formatTimeOfDay(group.data.from),
                  to: formatTimeOfDay(group.data.to),
                })}
              </dd>
            </div>
            <div>
              <dt>{t("group.age")}</dt>
              <dd>{groupAgeRange(group.data, t) ?? t("common.empty")}</dd>
            </div>
            <div>
              <dt>{t("group.members")}</dt>
              <dd>
                <GroupMemberCount group={group.data} />
              </dd>
            </div>
          </dl>

          <section className={styles.members} aria-labelledby="group-members-title">
            <div className={styles.header}>
              <h2 id="group-members-title">{t("groupMembers.title")}</h2>
              <div className={styles.headerActions}>
                {canExport ? (
                  <Button
                    variant="secondary"
                    disabled={!members.isSuccess}
                    onClick={() =>
                      downloadCsv(
                        t("export.fileName.groupMembers", { group: groupId, date: today }),
                        memberCsvRows(members.data?.items ?? [], t),
                      )
                    }
                  >
                    {t("export.csv")}
                  </Button>
                ) : null}
                {ability.can("update", "Group") ? (
                  <Button onClick={() => setAdding("member")}>{t("groupMembers.add")}</Button>
                ) : null}
              </div>
            </div>
            <GroupMembersTable groupId={groupId} />
          </section>

          <Dialog open={editing} onClose={closeEdit} title={t("groupForm.editTitle")}>
            <GroupForm group={group.data} onCancel={closeEdit} onSaved={closeEdit} />
          </Dialog>
          <Dialog open={adding === "member"} onClose={close} title={t("groupMemberForm.title")}>
            <AddGroupMemberForm
              key={createdMemberId}
              groupId={groupId}
              initialMemberId={createdMemberId}
              onNewMember={() => setAdding("newMember")}
              onCancel={close}
              onSaved={close}
            />
          </Dialog>
          <Dialog open={adding === "newMember"} onClose={close} title={t("memberForm.title")}>
            <MemberForm
              onCancel={() => setAdding("member")}
              onSaved={(created) => {
                setCreatedMemberId(created.id);
                setAdding("member");
              }}
            />
          </Dialog>
          <ConfirmDialog
            open={deleting}
            title={t("group.deleteConfirmTitle")}
            message={t("group.deleteConfirmText")}
            confirmLabel={t("common.delete")}
            pendingLabel={t("common.deleting")}
            pending={archiveGroup.isPending}
            error={archiveGroup.error ? errorMessage(toErrorCode(archiveGroup.error)) : undefined}
            onConfirm={() => archiveGroup.mutate(undefined, { onSuccess: () => void navigate({ to: "/groups" }) })}
            onCancel={closeConfirm}
          />
        </>
      ) : null}
    </div>
  );
};
