import type { MemberEmailsQuery } from "@repo/shared";
import { hasPreviousMonth, shiftMonth } from "@repo/shared/client";
import { useState } from "react";
import { useGroups } from "../../api/groups";
import { SelectField } from "../../components/SelectField";
import { formatMonth } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { useToday } from "../../lib/useToday";
import { groupName } from "../groups/groupName";
import styles from "./CollectEmails.module.css";
import { EmailList } from "./EmailList";
import { SectionError } from "./SectionError";

const earlierMonths = (month: string): string[] =>
  hasPreviousMonth(month) ? [shiftMonth(month, -1), ...earlierMonths(shiftMonth(month, -1))] : [];

const toQuery = (payment: string, month: string, groupId: string): MemberEmailsQuery => {
  const group = groupId === "" ? {} : { groupId };
  switch (payment) {
    case "overdue":
      return { payment, ...group };
    case "unpaid":
      return { payment, month, ...group };
    default:
      return { payment: "all", month, ...group };
  }
};

// Picks members by payment, month and group, and shows the emails to write to.
// In every field "" is the first option: everyone, this month, all groups.
export const CollectEmails = () => {
  const { t } = useMessages();
  const currentMonth = useToday().slice(0, 7);
  const groups = useGroups();
  const [payment, setPayment] = useState("");
  const [month, setMonth] = useState("");
  const [groupId, setGroupId] = useState("");
  const query = toQuery(payment, month || currentMonth, groupId);
  const isOverdue = query.payment === "overdue";

  return (
    <div className={styles.form}>
      <SelectField
        filter
        label={t("collectEmails.payment")}
        placeholder={t("collectEmails.payment.all")}
        value={payment}
        onChange={setPayment}
        options={[
          { value: "unpaid", label: t("collectEmails.payment.unpaid") },
          { value: "overdue", label: t("collectEmails.payment.overdue") },
        ]}
      />
      {/* Disabled, not removed, so the popup keeps its size. */}
      <SelectField
        filter
        label={t("collectEmails.month")}
        placeholder={isOverdue ? t("collectEmails.month.earlier") : formatMonth(currentMonth)}
        value={isOverdue ? "" : month}
        onChange={setMonth}
        options={earlierMonths(currentMonth).map((value) => ({ value, label: formatMonth(value) }))}
        disabled={isOverdue}
      />
      {groups.isError ? (
        <SectionError error={groups.error} onRetry={() => void groups.refetch()} />
      ) : (
        <SelectField
          filter
          label={t("collectEmails.group")}
          placeholder={t(groups.isPending ? "groups.loading" : "collectEmails.group.all")}
          value={groupId}
          onChange={setGroupId}
          options={(groups.data?.items ?? []).map((group) => ({ value: group.id, label: groupName(group, t) }))}
        />
      )}
      <EmailList query={query} />
    </div>
  );
};
