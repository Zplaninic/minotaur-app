import { MAX_MEMBER_SEARCH_LENGTH, type MemberResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useState } from "react";
import { useAbility } from "../api/auth";
import { useExportMembers } from "../api/members";
import { Button } from "../components/Button";
import { Dialog } from "../components/Dialog";
import { NoAccess } from "../components/NoAccess";
import { PageActions } from "../components/PageActions";
import { TextField } from "../components/TextField";
import { groupName } from "../features/groups/groupName";
import { ImportMembers } from "../features/members/ImportMembers";
import { memberCsvRows } from "../features/members/memberCsv";
import { MemberForm } from "../features/members/MemberForm";
import { MembersTable } from "../features/members/MembersTable";
import { downloadCsv } from "../lib/downloadCsv";
import { useDebouncedValue } from "../lib/useDebouncedValue";
import { useMessages } from "../lib/messages";
import { useToday } from "../lib/useToday";
import styles from "./MembersPage.module.css";

export const MembersPage = () => {
  const { errorMessage, t } = useMessages();
  const ability = useAbility();
  const today = useToday();
  const exportMembers = useExportMembers();
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<MemberResponse | undefined>();
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim());
  const close = () => setAdding(false);
  const closeEdit = () => setEditing(undefined);

  if (!ability.can("read", "Member")) {
    return <NoAccess />;
  }

  // The members the table lists: the same search and filter, every page.
  const exportCsv = () =>
    exportMembers.mutate(
      { unpaid: unpaidOnly, search: debouncedSearch },
      {
        onSuccess: ({ members, groupsByMember }) =>
          downloadCsv(
            t("export.fileName.members", { date: today }),
            memberCsvRows(members, t, (memberId) =>
              (groupsByMember.get(memberId) ?? []).map((group) => groupName(group, t)),
            ),
          ),
      },
    );

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>{t("members.title")}</h1>
        <PageActions
          primary={
            ability.can("create", "Member") ? <Button onClick={() => setAdding(true)}>{t("members.add")}</Button> : null
          }
        >
          {ability.can("export", "Member") ? (
            <Button variant="secondary" onClick={exportCsv} pending={exportMembers.isPending}>
              {t(exportMembers.isPending ? "export.exporting" : "export.csv")}
            </Button>
          ) : null}
          {/* An import also sets this month's subscriptions, which only admins manage. */}
          {ability.can("create", "Member") && ability.can("manage", "Subscription") ? (
            <Button variant="secondary" onClick={() => setImporting(true)}>
              {t("membersImport.open")}
            </Button>
          ) : null}
        </PageActions>
      </div>
      {exportMembers.isError ? <p role="alert">{errorMessage(toErrorCode(exportMembers.error))}</p> : null}
      <div className={styles.filters}>
        <div className={styles.search}>
          <TextField
            type="search"
            label={t("members.search")}
            value={search}
            onChange={setSearch}
            maxLength={MAX_MEMBER_SEARCH_LENGTH}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        {ability.can("read", "Subscription") ? (
          <label className={styles.filter}>
            <input type="checkbox" checked={unpaidOnly} onChange={(event) => setUnpaidOnly(event.target.checked)} />
            {t("members.unpaidOnly")}
          </label>
        ) : null}
      </div>
      <MembersTable onEdit={setEditing} unpaidOnly={unpaidOnly} search={debouncedSearch} />
      <Dialog open={adding} onClose={close} title={t("memberForm.title")}>
        <MemberForm onCancel={close} onSaved={close} />
      </Dialog>
      <Dialog open={importing} onClose={() => setImporting(false)} title={t("membersImport.title")}>
        <ImportMembers onClose={() => setImporting(false)} />
      </Dialog>
      <Dialog open={editing !== undefined} onClose={closeEdit} title={t("memberForm.editTitle")}>
        {/* Keyed by member, so the form starts fresh for each one. */}
        {editing ? <MemberForm key={editing.id} member={editing} onCancel={closeEdit} onSaved={closeEdit} /> : null}
      </Dialog>
    </div>
  );
};
