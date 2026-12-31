import type { AuditEventResponse } from "@repo/shared";
import { toErrorCode, type AuditEventFilters } from "@repo/shared/client";
import { useAuditEvents } from "../../api/auditEvents";
import { Button } from "../../components/Button";
import { formatDateTime, formatFirstName, formatMonth, formatPersonName, formatSessionDate, formatTimeOfDay } from "../../lib/format";
import { auditActionKey, type Translate, useMessages, weekdayKey } from "../../lib/messages";
import { describeChanges } from "./describeChanges";
import styles from "./ActivityTable.module.css";
import { TableSkeleton } from "../../components/TableSkeleton";

// What the event is about: the account, member, group, subscription, discount and when, one per line.
const targetLines = (event: AuditEventResponse, t: Translate): string[] => [
  ...(event.user ? [t("activity.target.user", { name: formatPersonName(event.user) })] : []),
  ...(event.member ? [formatPersonName(event.member)] : []),
  // Once accepted, the child is the member above; before that only the request knows them.
  ...(event.enrollmentChild && !event.member
    ? [t("activity.target.enrollmentChild", { name: event.enrollmentChild.name })]
    : []),
  ...(event.group
    ? [
        t("groups.name", {
          trainer: formatFirstName(event.group.owner.name),
          days: event.group.days.map((day) => t(weekdayKey(day))).join(", "),
          from: formatTimeOfDay(event.group.from),
          to: formatTimeOfDay(event.group.to),
        }),
      ]
    : []),
  ...(event.subscription ? [event.subscription.name] : []),
  ...(event.discount ? [event.discount.name] : []),
  ...(event.date
    ? [t("activity.target.session", { date: formatSessionDate(event.date) })]
    : event.month
      ? [formatMonth(event.month)]
      : []),
];

const Lines = ({ lines }: { lines: string[] }) =>
  lines.length === 0 ? null : (
    <ul className={styles.lines}>
      {lines.map((line, index) => (
        // The same text can appear twice, e.g. a member named like their trainer.
        <li key={index}>{line}</li>
      ))}
    </ul>
  );

type ActivityTableProps = {
  filters: AuditEventFilters;
  filtered: boolean;
};

export const ActivityTable = ({ filters, filtered }: ActivityTableProps) => {
  const { errorMessage, t } = useMessages();
  const events = useAuditEvents(filters);

  // A failed "load more" keeps the pages already shown; only a failed first page replaces them.
  if (!events.data) {
    if (!events.isError) {
      return <TableSkeleton label={t("activity.loading")} columns={5} />;
    }
    return (
      <div className={styles.state} role="alert">
        <p>{errorMessage(toErrorCode(events.error))}</p>
        <div>
          <Button variant="secondary" onClick={() => void events.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      </div>
    );
  }

  const items = events.data.pages.flatMap((page) => page.items);
  if (items.length === 0) {
    return <p className={styles.state}>{filtered ? t("activity.emptyFiltered") : t("activity.empty")}</p>;
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.scroll}>
        <table className={styles.table} data-stacked>
          <caption className={styles.caption}>{t("activity.table.caption")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("activity.table.when")}</th>
              <th scope="col">{t("activity.table.who")}</th>
              <th scope="col">{t("activity.table.action")}</th>
              <th scope="col">{t("activity.table.target")}</th>
              <th scope="col">{t("activity.table.details")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((event) => (
              <tr key={event.id}>
                <td className={styles.nowrap} data-label={t("activity.table.when")}>
                  <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time>
                </td>
                <td data-label={t("activity.table.who")}>{event.actor ? formatPersonName(event.actor) : t("activity.system")}</td>
                <th scope="row">{t(auditActionKey(event.action))}</th>
                <td data-label={t("activity.table.target")} data-empty={targetLines(event, t).length === 0 || undefined}>
                  <Lines lines={targetLines(event, t)} />
                </td>
                <td
                  data-label={t("activity.table.details")}
                  data-empty={describeChanges(event.changes, t).length === 0 || undefined}
                >
                  <Lines lines={describeChanges(event.changes, t)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {events.hasNextPage ? (
        <div>
          <Button variant="secondary" onClick={() => void events.fetchNextPage()} pending={events.isFetchingNextPage}>
            {events.isFetchingNextPage ? t("activity.loadingMore") : t("activity.loadMore")}
          </Button>
        </div>
      ) : null}
      {events.isFetchNextPageError ? <p role="alert">{errorMessage(toErrorCode(events.error))}</p> : null}
    </div>
  );
};
