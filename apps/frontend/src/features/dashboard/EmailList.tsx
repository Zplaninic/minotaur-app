import type { MemberEmailsQuery } from "@repo/shared";
import { useMemberEmails } from "../../api/members";
import { LoadingState } from "../../components/LoadingState";
import { useMessages } from "../../lib/messages";
import styles from "./CollectEmails.module.css";
import { EmailResult } from "./EmailResult";
import { SectionError } from "./SectionError";

// The emails of the members the filters match, to copy into a mail app.
export const EmailList = ({ query }: { query: MemberEmailsQuery }) => {
  const { t } = useMessages();
  const result = useMemberEmails(query);

  return (
    <div className={styles.results}>
      {result.data ? (
        // While the next list loads, this one only holds its space: it must not be copied.
        <div className={result.isFetching ? `${styles.result} ${styles.replaced}` : styles.result}>
          {/* Keyed by the filters, so "copied" never stands beside other emails. */}
          <EmailResult key={JSON.stringify(query)} payment={query.payment} result={result.data} />
        </div>
      ) : null}
      {result.isFetching ? (
        <div className={styles.loading}>
          <LoadingState label={t("collectEmails.loading")} />
        </div>
      ) : null}
      {result.isError && !result.isFetching ? (
        <SectionError error={result.error} onRetry={() => void result.refetch()} />
      ) : null}
    </div>
  );
};
