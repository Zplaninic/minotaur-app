import type { ArchivedMemberResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useAbility } from "../api/auth";
import { useEraseMember } from "../api/members";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { NoAccess } from "../components/NoAccess";
import { ArchivedMembersTable } from "../features/settings/ArchivedMembersTable";
import { formatPersonName } from "../lib/format";
import { useMessages } from "../lib/messages";
import styles from "./SettingsPage.module.css";

// Members who left. Their data stays until an admin erases it, one at a time.
export const SettingsArchivedMembersPage = () => {
  const { errorMessage, t } = useMessages();
  const ability = useAbility();
  const erase = useEraseMember();
  const [erasing, setErasing] = useState<ArchivedMemberResponse | undefined>();
  const close = () => {
    setErasing(undefined);
    erase.reset();
  };

  if (!ability.can("delete", "Member")) {
    return <NoAccess />;
  }

  return (
    <>
      <div className={styles.header}>
        <h2>{t("archivedMembers.title")}</h2>
      </div>
      <p>{t("archivedMembers.intro")}</p>
      <ArchivedMembersTable onErase={setErasing} />
      <ConfirmDialog
        open={erasing !== undefined}
        title={erasing ? t("archivedMembers.confirmTitle", { name: formatPersonName(erasing) }) : ""}
        message={t("archivedMembers.confirmText")}
        confirmLabel={t("archivedMembers.erase")}
        pendingLabel={t("archivedMembers.erasing")}
        pending={erase.isPending}
        error={erase.error ? errorMessage(toErrorCode(erase.error)) : undefined}
        onConfirm={() => erasing && erase.mutate(erasing.id, { onSuccess: close })}
        onCancel={close}
      />
    </>
  );
};
