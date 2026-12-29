import { MAX_MEMBER_SEARCH_LENGTH, type MemberResponse } from "@repo/shared";
import { toErrorCode } from "@repo/shared/client";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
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
import { memberListQuery, type MemberListSearch } from "../features/members/memberListSearch";
import { MemberForm } from "../features/members/MemberForm";
import { MembersTable } from "../features/members/MembersTable";
import { downloadCsv } from "../lib/downloadCsv";
import { useMessages } from "../lib/messages";
import { useSearchInput } from "../lib/useSearchInput";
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
  const router = useRouter();
  const navigate = useNavigate({ from: "/members" });
  const listSearch = useSearch({ from: "/app/members" });
  const canFilterUnpaid = ability.can("read", "Subscription");
  const query = memberListQuery(listSearch, canFilterUnpaid);
  const updateList = (update: (previous: MemberListSearch) => MemberListSearch) =>
    void navigate({ to: "/members", search: update, replace: true, resetScroll: false });
  // A new search or filter starts again from the first page.
  const [searchText, setSearchText] = useSearchInput(query.search, (search) => {
    // A link followed right after typing wins: do not come back from it.
    if (router.history.location.pathname !== "/members") {
      return;
    }
    updateList((previous) =>
      (previous.search ?? "") === search
        ? previous
        : { ...previous, search: search || undefined, page: undefined },
    );
  });
  const close = () => setAdding(false);
  const closeEdit = () => setEditing(undefined);

  if (!ability.can("read", "Member")) {
    return <NoAccess />;
  }

  // The members the table lists: the same search and filter, every page.
  const exportCsv = () =>
    exportMembers.mutate(
      { unpaid: query.unpaid, search: query.search },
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
            value={searchText}
            onChange={setSearchText}
            maxLength={MAX_MEMBER_SEARCH_LENGTH}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        {canFilterUnpaid ? (
          <label className={styles.filter}>
            <input
              type="checkbox"
              checked={query.unpaid}
              onChange={(event) => {
                const unpaid = event.target.checked || undefined;
                updateList((previous) => ({ ...previous, unpaid, page: undefined }));
              }}
            />
            {t("members.unpaidOnly")}
          </label>
        ) : null}
      </div>
      <MembersTable
        onEdit={setEditing}
        query={query}
        onPageChange={(page) => updateList((previous) => ({ ...previous, page: page > 1 ? page : undefined }))}
      />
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
