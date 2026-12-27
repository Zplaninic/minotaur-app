import { MIN_PASSWORD_LENGTH, teamRole } from "@repo/shared";
import {
  emptyTeamMemberDraft,
  toErrorCode,
  validateTeamMemberDraft,
  type TeamMemberDraft,
} from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useAllMembers } from "../../api/members";
import { useAddTeamMember } from "../../api/team";
import { Button } from "../../components/Button";
import { LoadingState } from "../../components/LoadingState";
import { SelectField } from "../../components/SelectField";
import { TextField } from "../../components/TextField";
import { formatPersonName } from "../../lib/format";
import { teamFieldErrorKey, teamRoleKey, useMessages } from "../../lib/messages";
import styles from "./TeamForm.module.css";

type AddTeamMemberFormProps = {
  onCancel: () => void;
  onSaved: () => void;
};

// Gives a new person or an existing member an account on the team, and a password.
export const AddTeamMemberForm = ({ onCancel, onSaved }: AddTeamMemberFormProps) => {
  const { errorMessage, t } = useMessages();
  const everyone = useAllMembers();
  const addTeamMember = useAddTeamMember();
  const [draft, setDraft] = useState<TeamMemberDraft>(emptyTeamMemberDraft);
  const [submitted, setSubmitted] = useState(false);

  // Members who already have an account are not offered: a climber joins the
  // team from the climbers page. Logging in needs an email, so members without
  // one are not offered either.
  const candidates = (everyone.data ?? []).filter((member) => member.user === null && member.email !== null);
  // Accounts need a surname; members may have none.
  const surnameMissing =
    draft.kind === "existing" && candidates.some((member) => member.id === draft.memberId && member.surname === null);

  const validation = validateTeamMemberDraft(draft);
  const errors = submitted && !validation.ok ? validation.errors : {};
  const fieldError = (field: string) => {
    const code = errors[field];
    return code ? t(teamFieldErrorKey(code)) : undefined;
  };
  const serverCode = addTeamMember.error ? toErrorCode(addTeamMember.error) : undefined;
  // A team member's email is their login name, so it is unique among them.
  const taken = serverCode === "CONFLICT" ? t("teamForm.error.emailTaken") : undefined;
  const formError = serverCode && serverCode !== "CONFLICT" ? errorMessage(serverCode) : undefined;

  const update = (changes: Partial<TeamMemberDraft>) => setDraft((current) => ({ ...current, ...changes }));

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (validation.ok && !surnameMissing) {
      addTeamMember.mutate(validation.body, { onSuccess: onSaved });
    }
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      <fieldset className={styles.kindRow}>
        <legend className={styles.kindLegend}>{t("teamForm.who")}</legend>
        {(["new", "existing"] as const).map((kind) => (
          <label key={kind} className={styles.kind}>
            <input
              type="radio"
              name="team-member-kind"
              value={kind}
              checked={draft.kind === kind}
              onChange={() => update({ kind })}
            />
            {t(kind === "new" ? "teamForm.kindNew" : "teamForm.kindExisting")}
          </label>
        ))}
      </fieldset>

      {draft.kind === "existing" ? (
        everyone.isPending ? (
          <LoadingState label={t("teamForm.membersLoading")} />
        ) : everyone.isError ? (
          <div className={styles.formError} role="alert">
            <p>{errorMessage(toErrorCode(everyone.error))}</p>
            <Button variant="secondary" onClick={() => void everyone.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        ) : candidates.length === 0 ? (
          <p>{t("teamForm.membersEmpty")}</p>
        ) : (
          <>
            <SelectField
              label={t("teamForm.member")}
              placeholder={t("teamForm.memberPlaceholder")}
              value={draft.memberId}
              onChange={(memberId) => update({ memberId })}
              options={candidates.map((member) => ({
                value: member.id,
                label: t("teamForm.memberOption", { name: formatPersonName(member), email: member.email ?? "" }),
              }))}
              error={surnameMissing ? t("teamForm.error.memberSurname") : (fieldError("memberId") ?? taken)}
              required
            />
            <p className={styles.hint}>{t("teamForm.existingHint")}</p>
          </>
        )
      ) : (
        <div className={styles.grid}>
          <TextField
            label={t("memberForm.name")}
            value={draft.name}
            onChange={(name) => update({ name })}
            error={fieldError("name")}
            autoComplete="off"
            required
          />
          <TextField
            label={t("memberForm.surname")}
            value={draft.surname}
            onChange={(surname) => update({ surname })}
            error={fieldError("surname")}
            autoComplete="off"
            required
          />
          <TextField
            label={t("memberForm.email")}
            type="email"
            value={draft.email}
            onChange={(email) => update({ email })}
            error={fieldError("email") ?? taken}
            autoComplete="off"
            required
          />
        </div>
      )}

      <div className={styles.grid}>
        <SelectField
          label={t("teamForm.role")}
          placeholder={t("teamForm.rolePlaceholder")}
          value={draft.role}
          onChange={(value) => {
            const role = teamRole.safeParse(value);
            if (role.success) {
              update({ role: role.data });
            }
          }}
          options={teamRole.options.map((role) => ({ value: role, label: t(teamRoleKey(role)) }))}
          required
        />
        <TextField
          label={t("teamForm.password", { min: MIN_PASSWORD_LENGTH })}
          value={draft.password}
          onChange={(password) => update({ password })}
          error={fieldError("password")}
          autoComplete="off"
          required
        />
      </div>
      <p className={styles.hint}>{t("teamForm.passwordHint")}</p>

      {formError ? (
        <p role="alert" className={styles.formError}>
          {formError}
        </p>
      ) : null}

      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" pending={addTeamMember.isPending}>
          {addTeamMember.isPending ? t("teamForm.submitting") : t("teamForm.submit")}
        </Button>
      </div>
    </form>
  );
};
