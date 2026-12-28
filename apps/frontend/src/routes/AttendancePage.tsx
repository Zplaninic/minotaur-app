import type { GroupAttendanceResponse, GroupResponse, Month } from "@repo/shared";
import {
  hasPreviousMonth,
  hasPreviousSession,
  isFutureDate,
  resolveSession,
  shiftMonth,
  stepSession,
  toErrorCode,
  type SessionPick,
} from "@repo/shared/client";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { useGroupAttendance } from "../api/attendance";
import { useAbility } from "../api/auth";
import { useGroup } from "../api/groups";
import { Button } from "../components/Button";
import { Dialog } from "../components/Dialog";
import { PageActions } from "../components/PageActions";
import { AddMonthMemberForm } from "../features/attendance/AddMonthMemberForm";
import { AddSessionForm } from "../features/attendance/AddSessionForm";
import navStyles from "../features/attendance/Attendance.module.css";
import { AttendanceError } from "../features/attendance/AttendanceError";
import { AttendanceOffline } from "../features/attendance/AttendanceOffline";
import { attendanceCsvRows } from "../features/attendance/attendanceCsv";
import { AttendanceGrid } from "../features/attendance/AttendanceGrid";
import { CreateMonthSessions } from "../features/attendance/CreateMonthSessions";
import { SessionBar } from "../features/attendance/SessionBar";
import { SessionChecklist } from "../features/attendance/SessionChecklist";
import { groupName } from "../features/groups/groupName";
import { MemberForm } from "../features/members/MemberForm";
import { downloadCsv } from "../lib/downloadCsv";
import { formatMonth, formatNumber, formatSessionDate } from "../lib/format";
import { useMessages } from "../lib/messages";
import { useNarrowScreen } from "../lib/useNarrowScreen";
import { useToday } from "../lib/useToday";
import styles from "./AttendancePage.module.css";
import { LoadingState } from "../components/LoadingState";
import { NoAccess } from "../components/NoAccess";
import { TableSkeleton } from "../components/TableSkeleton";

const ROUTE = "/app/groups/$groupId/attendance";

export const AttendancePage = () => {
  const { t } = useMessages();
  const { groupId } = useParams({ from: ROUTE });
  const search = useSearch({ from: ROUTE });
  const navigate = useNavigate({ from: "/groups/$groupId/attendance" });
  const ability = useAbility();
  const narrow = useNarrowScreen();
  const group = useGroup(groupId);
  const today = useToday();
  // An ISO date starts with its month.
  const month = search.month ?? today.slice(0, 7);
  const attendance = useGroupAttendance(groupId, month);
  // Which session the phone layout shows; the wide grid shows them all.
  const [pick, setPick] = useState<SessionPick>({ kind: "latest" });
  const [dialog, setDialog] = useState<"session" | "member" | "newMember" | undefined>();
  // A member just created from the month's picker, chosen when it reopens.
  const [createdMemberId, setCreatedMemberId] = useState<string | undefined>();
  const closeDialog = () => {
    setDialog(undefined);
    setCreatedMemberId(undefined);
  };

  if (!ability.can("read", "Attendance")) {
    return <NoAccess />;
  }

  const goTo = (target: Month, targetPick: SessionPick) => {
    setPick(targetPick);
    if (target !== month) {
      void navigate({ search: { month: target }, resetScroll: false });
    }
  };

  const sessions = attendance.data?.sessions ?? [];
  const session = resolveSession(sessions, pick, today);
  const members = attendance.data?.members ?? [];
  const step = (direction: -1 | 1) => {
    const next = stepSession(sessions, month, session?.id, direction);
    goTo(next.month, next.pick);
  };

  const notices = (
    <>
      <AttendanceError groupId={groupId} month={month} />
      <AttendanceOffline groupId={groupId} month={month} />
    </>
  );

  return (
    <div className={styles.page} data-layout="wide" data-sticky-bar={narrow || undefined}>
      <Link to="/groups/$groupId" params={{ groupId }} className={styles.back}>
        {t("attendance.back")}
      </Link>

      <div className={styles.header}>
        <div>
          <h1>{t("attendance.title")}</h1>
          {group.isSuccess ? <p className={styles.group}>{groupName(group.data, t)}</p> : null}
        </div>
        {/* In place, disabled, while the month loads, so the buttons do not move. */}
        <PageActions>
          {ability.can("export", "Attendance") && (attendance.isPending || members.length > 0) ? (
            <Button
              variant="secondary"
              disabled={!attendance.data}
              onClick={() => {
                if (attendance.data) {
                  downloadCsv(
                    t("export.fileName.attendance", { group: groupId, month }),
                    attendanceCsvRows(attendance.data, t, ability.can("read", "Subscription")),
                  );
                }
              }}
            >
              {t("export.csv")}
            </Button>
          ) : null}
          {ability.can("update", "Attendance") && (attendance.isPending || sessions.length > 0) ? (
            <Button variant="secondary" disabled={!attendance.data} onClick={() => setDialog("member")}>
              {t("attendance.addMember")}
            </Button>
          ) : null}
          {ability.can("create", "Attendance") ? (
            <Button variant="secondary" onClick={() => setDialog("session")}>
              {t("attendance.addSession")}
            </Button>
          ) : null}
        </PageActions>
      </div>

      {narrow ? (
        <SessionBar
          title={session ? formatSessionDate(session.date) : formatMonth(month)}
          count={
            session && members.length > 0
              ? t("attendance.count", {
                  count: formatNumber(members.filter((member) => member.attendedSessionIds.includes(session.id)).length),
                  total: formatNumber(members.length),
                })
              : undefined
          }
          canGoBack={hasPreviousSession(sessions, month, session?.id)}
          onStep={step}
        >
          {notices}
        </SessionBar>
      ) : (
        <nav className={navStyles.nav} aria-label={t("attendance.monthNav")}>
          {hasPreviousMonth(month) ? (
            <Link
              to="/groups/$groupId/attendance"
              params={{ groupId }}
              search={{ month: shiftMonth(month, -1) }}
              resetScroll={false}
              className={navStyles.arrow}
              aria-label={t("attendance.previousMonth")}
            >
              ‹
            </Link>
          ) : (
            // The first month: nothing before it.
            <button type="button" className={navStyles.arrow} disabled aria-label={t("attendance.previousMonth")}>
              ‹
            </button>
          )}
          <p className={navStyles.navLabel} aria-live="polite">
            {formatMonth(month)}
          </p>
          <Link
            to="/groups/$groupId/attendance"
            params={{ groupId }}
            search={{ month: shiftMonth(month, 1) }}
            resetScroll={false}
            className={navStyles.arrow}
            aria-label={t("attendance.nextMonth")}
          >
            ›
          </Link>
        </nav>
      )}

      {narrow ? null : notices}

      <AttendanceBody
        groupId={groupId}
        month={month}
        today={today}
        narrow={narrow}
        group={group.data}
        attendance={attendance.data}
        session={session}
        loading={attendance.isPending || group.isPending}
        error={attendance.error ?? group.error}
        onRetry={() => void Promise.all([attendance.refetch(), group.refetch()])}
      />

      <Dialog open={dialog === "member"} onClose={closeDialog} title={t("monthMemberForm.title")}>
        <AddMonthMemberForm
          key={createdMemberId}
          groupId={groupId}
          month={month}
          initialMemberId={createdMemberId}
          onNewMember={() => setDialog("newMember")}
          onCancel={closeDialog}
          onSaved={closeDialog}
        />
      </Dialog>

      <Dialog open={dialog === "newMember"} onClose={closeDialog} title={t("memberForm.title")}>
        <MemberForm
          onCancel={() => setDialog("member")}
          onSaved={(created) => {
            setCreatedMemberId(created.id);
            setDialog("member");
          }}
        />
      </Dialog>

      <Dialog open={dialog === "session"} onClose={closeDialog} title={t("sessionForm.title")}>
        <AddSessionForm
          groupId={groupId}
          today={today}
          onCancel={closeDialog}
          onSaved={(created) => {
            closeDialog();
            goTo(created.date.slice(0, 7), { kind: "id", id: created.id });
          }}
        />
      </Dialog>
    </div>
  );
};

type AttendanceBodyProps = {
  groupId: string;
  month: Month;
  today: string;
  narrow: boolean;
  group: GroupResponse | undefined;
  attendance: GroupAttendanceResponse | undefined;
  session: GroupAttendanceResponse["sessions"][number] | undefined;
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
};

// Loading, error and empty states, then the grid or the checklist.
const AttendanceBody = ({
  groupId,
  month,
  today,
  narrow,
  group,
  attendance,
  session,
  loading,
  error,
  onRetry,
}: AttendanceBodyProps) => {
  const { errorMessage, t } = useMessages();
  // Kept here so it stays on while stepping between months.
  const [editing, setEditing] = useState(false);
  if (error) {
    return (
      <div className={navStyles.state} role="alert">
        <p>{errorMessage(toErrorCode(error))}</p>
        <div>
          <Button variant="secondary" onClick={onRetry}>
            {t("common.retry")}
          </Button>
        </div>
      </div>
    );
  }
  if (loading || !group || !attendance) {
    return narrow ? (
      <LoadingState label={t("attendance.loading")} variant="card" />
    ) : (
      <TableSkeleton label={t("attendance.loading")} columns={8} rows={8} />
    );
  }
  if (attendance.sessions.length === 0) {
    return <CreateMonthSessions groupId={groupId} month={month} days={group.days} today={today} />;
  }
  if (attendance.members.length === 0) {
    return <p className={navStyles.state}>{t("attendance.noMembers")}</p>;
  }

  // New members come last, so they are easy to find.
  const members = [
    ...attendance.members.filter((member) => !member.isNew),
    ...attendance.members.filter((member) => member.isNew),
  ];
  const hasFuture = narrow
    ? session !== undefined && isFutureDate(session.date, today)
    : attendance.sessions.some((item) => isFutureDate(item.date, today));

  // On phones above the list, where it explains why nothing can be ticked.
  const futureHint = hasFuture ? <p className={navStyles.hint}>{t("attendance.futureHint")}</p> : null;

  return (
    <>
      {narrow ? futureHint : null}
      {narrow && session ? (
        <SessionChecklist
          groupId={groupId}
          month={month}
          session={session}
          members={members}
          today={today}
        />
      ) : (
        <AttendanceGrid
          groupId={groupId}
          month={month}
          data={{ ...attendance, members }}
          today={today}
          editing={editing}
          onEditingChange={setEditing}
        />
      )}
      {narrow ? null : futureHint}
    </>
  );
};
