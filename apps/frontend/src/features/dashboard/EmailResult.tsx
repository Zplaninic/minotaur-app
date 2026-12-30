import type { MemberEmailsQuery, MemberEmailsResponse } from "@repo/shared";
import { useId, useState } from "react";
import { Button } from "../../components/Button";
import fieldStyles from "../../components/Field.module.css";
import { formatNumber, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./CollectEmails.module.css";

type CopyState = "idle" | "copied" | "failed";

type EmailResultProps = {
  payment: MemberEmailsQuery["payment"];
  result: MemberEmailsResponse;
};

// The collected emails with a copy button, and the members who have none.
export const EmailResult = ({ payment, result }: EmailResultProps) => {
  const { t } = useMessages();
  const emailsId = useId();
  const [copy, setCopy] = useState<CopyState>("idle");

  const { emails, memberCount, membersWithoutEmail } = result;
  if (memberCount === 0) {
    return <p>{t(payment === "all" ? "collectEmails.emptyRoster" : "collectEmails.emptyUnpaid")}</p>;
  }

  const list = emails.join(", ");
  const onCopy = () => {
    navigator.clipboard.writeText(list).then(
      () => setCopy("copied"),
      () => setCopy("failed"),
    );
  };

  return (
    <>
      {emails.length > 0 ? (
        <>
          <div className={fieldStyles.field}>
            <label htmlFor={emailsId} className={fieldStyles.label}>
              {t("collectEmails.emails", { emails: formatNumber(emails.length), members: formatNumber(memberCount) })}
            </label>
            <textarea id={emailsId} className={`${fieldStyles.control} ${styles.emails}`} value={list} readOnly rows={6} />
            <p className={fieldStyles.hint}>{t("collectEmails.bccHint")}</p>
          </div>
          <div className={styles.actions}>
            <Button onClick={onCopy}>{t("collectEmails.copy")}</Button>
          </div>
          {/* Below the button, so it does not move when it appears. */}
          {copy === "copied" ? <output>{t("collectEmails.copied")}</output> : null}
          {copy === "failed" ? <p role="alert">{t("collectEmails.copyFailed")}</p> : null}
        </>
      ) : null}
      {membersWithoutEmail.length > 0 ? (
        <div className={styles.missing}>
          <p className={fieldStyles.label}>
            {t("collectEmails.withoutEmail", { count: formatNumber(membersWithoutEmail.length) })}
          </p>
          <p>{membersWithoutEmail.map(formatPersonName).join(", ")}</p>
        </div>
      ) : null}
    </>
  );
};
