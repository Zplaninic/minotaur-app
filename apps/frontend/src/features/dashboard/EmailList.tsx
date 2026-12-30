import type { MemberEmailsQuery } from "@repo/shared";
import { useId, useState } from "react";
import { useMemberEmails } from "../../api/members";
import { Button } from "../../components/Button";
import fieldStyles from "../../components/Field.module.css";
import { LoadingState } from "../../components/LoadingState";
import { formatNumber, formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import styles from "./CollectEmails.module.css";
import { SectionError } from "./SectionError";

type CopyState = "idle" | "copied" | "failed";

// The emails of the members the filters match, to copy into a mail app.
export const EmailList = ({ query }: { query: MemberEmailsQuery }) => {
  const { t } = useMessages();
  const emailsId = useId();
  const result = useMemberEmails(query);
  const [copy, setCopy] = useState<CopyState>("idle");

  // Never offer to copy a list that is being replaced.
  if (result.isPending || result.isFetching) {
    return <LoadingState label={t("collectEmails.loading")} />;
  }
  if (result.isError) {
    return <SectionError error={result.error} onRetry={() => void result.refetch()} />;
  }

  const { emails, memberCount, membersWithoutEmail } = result.data;
  if (memberCount === 0) {
    return <p>{t(query.payment === "all" ? "collectEmails.emptyRoster" : "collectEmails.emptyUnpaid")}</p>;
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
