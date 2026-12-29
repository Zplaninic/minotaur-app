import { ageOn, toErrorCode } from "@repo/shared/client";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { useAbility } from "../api/auth";
import { useMember, useMemberHistory } from "../api/members";
import { Button } from "../components/Button";
import { Dialog } from "../components/Dialog";
import { EmailText } from "../components/EmailText";
import { LoadingState } from "../components/LoadingState";
import { NoAccess } from "../components/NoAccess";
import { groupName } from "../features/groups/groupName";
import { MemberDiscount } from "../features/members/MemberDiscount";
import { MemberForm } from "../features/members/MemberForm";
import { MemberMonthsTable } from "../features/members/MemberMonthsTable";
import { formatCalendarDate, formatNumber, formatPersonName } from "../lib/format";
import { useMessages } from "../lib/messages";
import styles from "./MemberPage.module.css";

// One member: their details and guardians, their groups, and their months.
export const MemberPage = () => {
  const { errorMessage, t } = useMessages();
  const { memberId } = useParams({ from: "/app/members/$memberId" });
  const ability = useAbility();
  const canRead = ability.can("read", "Member");
  const canReadHistory = canRead && ability.can("read", "Attendance");
  const member = useMember(memberId, { enabled: canRead });
  const history = useMemberHistory(memberId, { enabled: canReadHistory });
  const [editing, setEditing] = useState(false);
  const closeEdit = () => setEditing(false);
  // Fixed for the life of the page, so the age does not change while it is open.
  const [today] = useState(() => new Date());

  if (!canRead) {
    return <NoAccess />;
  }

  return (
    <div className={styles.page}>
      <Link to="/members" className={styles.back}>
        {t("member.back")}
      </Link>

      {member.isPending ? <LoadingState label={t("member.loading")} variant="card" /> : null}
      {member.isError ? (
        <div className={styles.state} role="alert">
          <p>{errorMessage(toErrorCode(member.error))}</p>
          <div>
            <Button variant="secondary" onClick={() => void member.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        </div>
      ) : null}
      {member.isSuccess ? (
        <>
          <div className={styles.header}>
            <h1>
              {formatPersonName(member.data)}
              {member.data.user?.role === "trainer" ? <span className={styles.label}>{t("members.trainerLabel")}</span> : null}
            </h1>
            {ability.can("update", "Member") ? (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                {t("members.edit")}
              </Button>
            ) : null}
          </div>

          <dl className={styles.facts}>
            <div>
              <dt>{t("members.table.birthday")}</dt>
              <dd>
                {member.data.birthday
                  ? t("member.birthdayWithAge", {
                      date: formatCalendarDate(member.data.birthday),
                      age: formatNumber(ageOn(member.data.birthday, today)),
                    })
                  : t("common.empty")}
              </dd>
            </div>
            <div>
              <dt>{t("memberForm.taxNumber")}</dt>
              <dd>{member.data.taxNumber ?? t("common.empty")}</dd>
            </div>
            <div>
              <dt>{t("members.table.email")}</dt>
              <dd>
                {member.data.email ? (
                  <a href={`mailto:${member.data.email}`}>
                    <EmailText email={member.data.email} />
                  </a>
                ) : (
                  t("common.empty")
                )}
              </dd>
            </div>
            <div>
              <dt>{t("members.table.phone")}</dt>
              <dd>
                {member.data.phone ? <a href={`tel:${member.data.phone}`}>{member.data.phone}</a> : t("common.empty")}
              </dd>
            </div>
          </dl>

          <section className={styles.section} aria-labelledby="member-guardians-title">
            <h2 id="member-guardians-title">{t("members.table.guardians")}</h2>
            {member.data.guardians.length === 0 ? (
              <p className={styles.state}>{t("member.guardiansEmpty")}</p>
            ) : (
              <ul className={styles.cards}>
                {member.data.guardians.map((guardian) => (
                  <li key={guardian.id} className={styles.card}>
                    <span className={styles.cardTitle}>{formatPersonName(guardian)}</span>
                    {guardian.email ? (
                      <a href={`mailto:${guardian.email}`}>
                        <span>
                          <EmailText email={guardian.email} />
                        </span>
                      </a>
                    ) : null}
                    {guardian.phone ? <a href={`tel:${guardian.phone}`}>{guardian.phone}</a> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {ability.can("read", "Subscription") ? <MemberDiscount memberId={memberId} /> : null}

          {canReadHistory ? (
            <>
              {history.isPending ? <LoadingState label={t("member.historyLoading")} variant="card" /> : null}
              {history.isError ? (
                <div className={styles.state} role="alert">
                  <p>{errorMessage(toErrorCode(history.error))}</p>
                  <div>
                    <Button variant="secondary" onClick={() => void history.refetch()}>
                      {t("common.retry")}
                    </Button>
                  </div>
                </div>
              ) : null}
              {history.isSuccess ? (
                <>
                  <section className={styles.section} aria-labelledby="member-groups-title">
                    <h2 id="member-groups-title">{t("member.groups")}</h2>
                    {history.data.groups.length === 0 ? (
                      <p className={styles.state}>{t("member.groupsEmpty")}</p>
                    ) : (
                      <ul className={styles.cards}>
                        {history.data.groups.map((group) => (
                          <li key={group.id} className={styles.card}>
                            <Link to="/groups/$groupId" params={{ groupId: group.id }} className={styles.cardTitle}>
                              {groupName(group, t)}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className={styles.section} aria-labelledby="member-months-title">
                    <h2 id="member-months-title">{t("member.months.title")}</h2>
                    <MemberMonthsTable months={history.data.months} />
                  </section>
                </>
              ) : null}
            </>
          ) : null}

          <Dialog open={editing} onClose={closeEdit} title={t("memberForm.editTitle")}>
            {editing ? <MemberForm member={member.data} onCancel={closeEdit} onSaved={closeEdit} /> : null}
          </Dialog>
        </>
      ) : null}
    </div>
  );
};
