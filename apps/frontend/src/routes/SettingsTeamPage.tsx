import type { TeamMemberResponse } from "@repo/shared";
import { toErrorCode, type ClientErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useAbility, useMe } from "../api/auth";
import { useRemoveTeamMember } from "../api/team";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Dialog } from "../components/Dialog";
import { AddTeamMemberForm } from "../features/settings/AddTeamMemberForm";
import { ManageTeamMember } from "../features/settings/ManageTeamMember";
import { TeamTable } from "../features/settings/TeamTable";
import { formatPersonName } from "../lib/format";
import { useMessages } from "../lib/messages";
import styles from "./SettingsPage.module.css";

// Who can log in: trainers and admins.
export const SettingsTeamPage = () => {
  const { errorMessage, t } = useMessages();
  const ability = useAbility();
  const me = useMe();
  const removeTeamMember = useRemoveTeamMember();
  const [adding, setAdding] = useState(false);
  const [managing, setManaging] = useState<TeamMemberResponse | undefined>();
  const [removing, setRemoving] = useState<TeamMemberResponse | undefined>();
  const close = () => setAdding(false);
  const closeManage = () => setManaging(undefined);
  const closeRemove = () => {
    setRemoving(undefined);
    removeTeamMember.reset();
  };
  // The only conflict a removal can run into.
  const removeError = (code: ClientErrorCode) =>
    code === "CONFLICT" ? t("team.error.ownsGroups") : errorMessage(code);

  return (
    <>
      <div className={styles.header}>
        <h2>{t("team.title")}</h2>
        {ability.can("create", "Team") ? <Button onClick={() => setAdding(true)}>{t("team.add")}</Button> : null}
      </div>
      <p>{t("team.intro")}</p>
      <TeamTable onManage={setManaging} />

      <Dialog open={adding} onClose={close} title={t("teamForm.title")}>
        {adding ? <AddTeamMemberForm onCancel={close} onSaved={close} /> : null}
      </Dialog>
      <Dialog
        open={managing !== undefined}
        onClose={closeManage}
        title={managing ? t("team.manageTitle", { name: formatPersonName(managing) }) : ""}
      >
        {/* Keyed by member, so the forms start fresh for each one. */}
        {managing ? (
          <ManageTeamMember
            key={managing.id}
            member={managing}
            isSelf={managing.id === me.data?.memberId}
            onClose={closeManage}
            onRemove={() => {
              setRemoving(managing);
              closeManage();
            }}
          />
        ) : null}
      </Dialog>
      <ConfirmDialog
        open={removing !== undefined}
        title={removing ? t("team.removeConfirmTitle", { name: formatPersonName(removing) }) : ""}
        message={t("team.removeConfirmText")}
        confirmLabel={t("team.manage.removeButton")}
        pendingLabel={t("common.removing")}
        pending={removeTeamMember.isPending}
        error={removeTeamMember.error ? removeError(toErrorCode(removeTeamMember.error)) : undefined}
        onConfirm={() => removing && removeTeamMember.mutate(removing.id, { onSuccess: closeRemove })}
        onCancel={closeRemove}
      />
    </>
  );
};
