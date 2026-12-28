import type { Month } from "@repo/shared";
import { onlineManager, useMutationState } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { attendanceMutationKey } from "../../api/attendance";
import { useMessages } from "../../lib/messages";
import styles from "./Attendance.module.css";

type AttendanceOfflineProps = {
  groupId: string;
  month: Month;
};

// Ticks made without a connection wait in memory until it is back. They look
// ticked, so this says that they are not saved yet.
export const AttendanceOffline = ({ groupId, month }: AttendanceOfflineProps) => {
  const { t } = useMessages();
  const online = useSyncExternalStore(onlineManager.subscribe, () => onlineManager.isOnline());
  const waiting = useMutationState({
    filters: { mutationKey: attendanceMutationKey(groupId, month), status: "pending" },
    select: (mutation) => mutation.mutationId,
  });

  if (online || waiting.length === 0) {
    return null;
  }
  return <output className={styles.error}>{t("attendance.offline")}</output>;
};
