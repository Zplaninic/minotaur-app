import type { AttendanceMemberResponse, Month } from "@repo/shared";
import { memo, useId, useRef, useState } from "react";
import { NewBadge } from "../../components/NewBadge";
import { formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { AttendanceCheckbox } from "./AttendanceCheckbox";
import { MonthCommentInput } from "./MonthCommentInput";
import { MonthPaidCheckbox } from "./MonthPaidCheckbox";
import { MonthSubscriptionSelect } from "./MonthSubscriptionSelect";
import { NewMemberToggle } from "./NewMemberToggle";
import { UnpaidBadge } from "./UnpaidBadge";
import styles from "./SessionChecklist.module.css";

type SessionChecklistRowProps = {
  groupId: string;
  month: Month;
  sessionId: string;
  member: AttendanceMemberResponse;
  canTick: boolean;
  canMarkNew: boolean;
  // Future sessions cannot be ticked yet.
  future: boolean;
};

// A tap anywhere on the member ticks them. The month's subscription, payment
// and comment open below. Memoized, so a tick redraws one row, not the list.
export const SessionChecklistRow = memo(
  ({ groupId, month, sessionId, member, canTick, canMarkNew, future }: SessionChecklistRowProps) => {
    const { t } = useMessages();
    const detailsId = useId();
    const details = useRef<HTMLDivElement>(null);
    // Stays rendered after the first opening, so a comment being saved or
    // refused is still there when it opens again.
    const [state, setState] = useState<"unopened" | "open" | "closed">("unopened");
    const open = state === "open";
    const name = formatPersonName(member);

    const toggle = () => {
      // Phones can keep the field focused; leaving it saves the comment.
      if (open && document.activeElement instanceof HTMLElement && details.current?.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      setState(open ? "closed" : "open");
    };

    return (
      <li className={member.isNew ? styles.newMember : undefined}>
        <div className={styles.member}>
          <AttendanceCheckbox
            layout="row"
            groupId={groupId}
            month={month}
            sessionId={sessionId}
            memberId={member.id}
            checked={member.attendedSessionIds.includes(sessionId)}
            disabled={!canTick || future}
            label={name}
          >
            <span className={styles.text}>
              <span className={styles.name}>
                {name}
                {member.isNew ? <NewBadge /> : null}
                <UnpaidBadge memberId={member.id} />
              </span>
              <span className={styles.summary}>
                {member.subscription
                  ? t(
                      member.waived
                        ? "attendance.summaryWaived"
                        : member.paid
                          ? "attendance.summaryPaid"
                          : "attendance.summaryNotPaid",
                      { subscription: member.subscription.name },
                    )
                  : t("attendance.noSubscription")}
              </span>
              {member.comment ? <span className={styles.note}>{member.comment}</span> : null}
            </span>
          </AttendanceCheckbox>
          <button
            type="button"
            className={styles.expand}
            aria-expanded={open}
            aria-controls={state === "unopened" ? undefined : detailsId}
            aria-label={t("attendance.detailsLabel", { name })}
            onClick={toggle}
          >
            <span aria-hidden="true">›</span>
          </button>
        </div>
        {state === "unopened" ? null : (
          <div id={detailsId} ref={details} className={styles.details} hidden={!open}>
            <div className={styles.field}>
              <span className={styles.caption} aria-hidden="true">
                {t("attendance.table.subscription")}
              </span>
              <div className={styles.payment}>
                <MonthSubscriptionSelect groupId={groupId} month={month} member={member} disabled={!canTick} />
                <MonthPaidCheckbox groupId={groupId} month={month} member={member} disabled={!canTick} layout="row" />
              </div>
            </div>
            <div className={styles.field}>
              <span className={styles.caption} aria-hidden="true">
                {t("attendance.table.comment")}
              </span>
              <MonthCommentInput groupId={groupId} month={month} member={member} disabled={!canTick} layout="row" />
            </div>
            {canMarkNew ? (
              <div className={styles.markNew}>
                <NewMemberToggle member={member} />
              </div>
            ) : null}
          </div>
        )}
      </li>
    );
  },
);
