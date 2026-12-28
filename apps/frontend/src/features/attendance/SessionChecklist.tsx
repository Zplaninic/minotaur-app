import type { AttendanceMemberResponse, Month, TrainingSessionResponse } from "@repo/shared";
import { isFutureDate } from "@repo/shared/client";
import { useAbility } from "../../api/auth";
import { SessionChecklistRow } from "./SessionChecklistRow";
import styles from "./SessionChecklist.module.css";

type SessionChecklistProps = {
  groupId: string;
  month: Month;
  session: TrainingSessionResponse;
  members: readonly AttendanceMemberResponse[];
  today: string;
};

// One session, one tappable row per member: the phone layout.
export const SessionChecklist = ({ groupId, month, session, members, today }: SessionChecklistProps) => {
  const ability = useAbility();
  const canTick = ability.can("update", "Attendance");
  const canMarkNew = ability.can("update", "Member");
  const future = isFutureDate(session.date, today);

  return (
    <ul className={styles.list}>
      {members.map((member) => (
        <SessionChecklistRow
          key={member.id}
          groupId={groupId}
          month={month}
          sessionId={session.id}
          member={member}
          canTick={canTick}
          canMarkNew={canMarkNew}
          future={future}
        />
      ))}
    </ul>
  );
};
