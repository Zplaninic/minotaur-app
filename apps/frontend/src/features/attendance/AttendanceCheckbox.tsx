import type { Month } from "@repo/shared";
import type { ReactNode } from "react";
import { useSetAttendance } from "../../api/attendance";
import styles from "./AttendanceCheckbox.module.css";

type AttendanceCheckboxProps = {
  groupId: string;
  month: Month;
  sessionId: string;
  memberId: string;
  checked: boolean;
  disabled: boolean;
  // Read by screen readers. Children are shown next to the box.
  label: string;
  children?: ReactNode;
  layout: "cell" | "row";
};

export const AttendanceCheckbox = ({
  groupId,
  month,
  sessionId,
  memberId,
  checked,
  disabled,
  label,
  children,
  layout,
}: AttendanceCheckboxProps) => {
  const setAttendance = useSetAttendance(groupId, month, sessionId, memberId);
  return (
    <label className={styles[layout]}>
      <input
        type="checkbox"
        className={layout === "row" ? styles.mark : styles.box}
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => setAttendance.mutate(event.target.checked)}
      />
      {children}
    </label>
  );
};
