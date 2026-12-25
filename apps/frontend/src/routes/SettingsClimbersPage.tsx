import type { ClimberResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useArchiveClimber } from "../api/climbers";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Dialog } from "../components/Dialog";
import { ClimbersTable } from "../features/settings/ClimbersTable";
import { ManageClimber } from "../features/settings/ManageClimber";
import { formatPersonName } from "../lib/format";
import { useMessages } from "../lib/messages";
import styles from "./SettingsPage.module.css";

// The accounts of climbers who signed up with the gym's link.
export const SettingsClimbersPage = () => {
  const { errorMessage, t } = useMessages();
  const archiveClimber = useArchiveClimber();
  const [managing, setManaging] = useState<ClimberResponse | undefined>();
  const [archiving, setArchiving] = useState<ClimberResponse | undefined>();
  const closeManage = () => setManaging(undefined);
  const closeArchive = () => {
    setArchiving(undefined);
    archiveClimber.reset();
  };

  return (
    <>
      <div className={styles.header}>
        <h2>{t("climbers.title")}</h2>
      </div>
      <p>{t("climbers.intro")}</p>
      <ClimbersTable onManage={setManaging} />

      <Dialog
        open={managing !== undefined}
        onClose={closeManage}
        title={managing ? t("climbers.manageTitle", { name: formatPersonName(managing) }) : ""}
      >
        {/* Keyed by climber, so the forms start fresh for each one. */}
        {managing ? (
          <ManageClimber
            key={managing.id}
            climber={managing}
            onClose={closeManage}
            onArchive={() => {
              setArchiving(managing);
              closeManage();
            }}
          />
        ) : null}
      </Dialog>
      <ConfirmDialog
        open={archiving !== undefined}
        title={archiving ? t("climbers.archive.confirmTitle", { name: formatPersonName(archiving) }) : ""}
        message={t("climbers.archive.confirmText")}
        confirmLabel={t("climbers.archive.button")}
        pendingLabel={t("common.removing")}
        pending={archiveClimber.isPending}
        error={archiveClimber.error ? errorMessage(toErrorCode(archiveClimber.error)) : undefined}
        onConfirm={() => archiving && archiveClimber.mutate(archiving.id, { onSuccess: closeArchive })}
        onCancel={closeArchive}
      />
    </>
  );
};
