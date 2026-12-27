import { MIN_PASSWORD_LENGTH, teamRole, type ClimberResponse, type TeamRole } from "@repo/shared";
import { toErrorCode, validateUserPassword } from "@repo/shared/client";
import { useState, type FormEvent } from "react";
import { useLinkClimberMember, useSetClimberPassword } from "../../api/climbers";
import { useAllMembers } from "../../api/members";
import { useAddTeamMember } from "../../api/team";
import { Button } from "../../components/Button";
import { LoadingState } from "../../components/LoadingState";
import { SelectField } from "../../components/SelectField";
import { TextField } from "../../components/TextField";
import { formatPersonName } from "../../lib/format";
import { teamRoleKey, useMessages } from "../../lib/messages";
import styles from "./TeamForm.module.css";

type ManageClimberProps = {
  climber: ClimberResponse;
  onClose: () => void;
  onArchive: () => void;
};

// One climber: the club member they are, a temporary password, joining the
// team, and removing their account.
export const ManageClimber = ({ climber, onClose, onArchive }: ManageClimberProps) => {
  const { errorMessage, t } = useMessages();
  const everyone = useAllMembers();
  const link = useLinkClimberMember(climber.id);
  const setPassword = useSetClimberPassword(climber.id);
  const addToTeam = useAddTeamMember();
  const [memberId, setMemberId] = useState(climber.member?.id ?? climber.suggestedMembers[0]?.id ?? "");
  const [password, setPasswordText] = useState("");
  const [passwordSubmitted, setPasswordSubmitted] = useState(false);
  const [role, setRole] = useState<TeamRole | "">("");

  const passwordValidation = validateUserPassword(password);
  const linkCode = link.error ? toErrorCode(link.error) : undefined;
  // Someone else linked the member in the meantime.
  const linkError = linkCode ? (linkCode === "CONFLICT" ? t("climbers.link.taken") : errorMessage(linkCode)) : undefined;

  const suggestedIds = new Set(climber.suggestedMembers.map((member) => member.id));
  const current = climber.member ? [{ value: climber.member.id, label: formatPersonName(climber.member) }] : [];
  const suggested = climber.suggestedMembers.map((member) => ({
    value: member.id,
    label: formatPersonName(member),
    group: t("climbers.link.sameEmail"),
  }));
  const others = (everyone.data ?? [])
    .filter((member) => member.user === null && !suggestedIds.has(member.id))
    .map((member) => ({ value: member.id, label: formatPersonName(member), group: t("climbers.link.otherMembers") }));

  // Accounts need a surname; members may have none.
  const surnameMissing = [...climber.suggestedMembers, ...(everyone.data ?? [])].some(
    (member) => member.id === memberId && member.surname === null,
  );

  const onLinkSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    link.mutate({ memberId: memberId === "" ? null : memberId }, { onSuccess: onClose });
  };

  const onPasswordSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordSubmitted(true);
    if (passwordValidation.ok) {
      setPassword.mutate(passwordValidation.body, {
        onSuccess: () => {
          setPasswordText("");
          setPasswordSubmitted(false);
        },
      });
    }
  };

  const onTeamSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (role !== "") {
      addToTeam.mutate({ kind: "climber", userId: climber.id, role }, { onSuccess: onClose });
    }
  };

  return (
    <div className={styles.form}>
      {/* Signup takes any email without checking it, so a match proves nothing. */}
      <p className={styles.warning}>{t("climbers.unverifiedEmail", { email: climber.email })}</p>
      <form className={styles.section} onSubmit={onLinkSubmit} noValidate>
        <h3>{t("climbers.link.title")}</h3>
        <p className={styles.hint}>{t("climbers.link.hint")}</p>
        {everyone.isPending ? (
          <LoadingState label={t("teamForm.membersLoading")} />
        ) : (
          <>
            {everyone.isError ? <p role="alert">{errorMessage(toErrorCode(everyone.error))}</p> : null}
            <SelectField
              label={t("climbers.link.member")}
              placeholder={t("climbers.notLinked")}
              value={memberId}
              onChange={setMemberId}
              options={[...current, ...suggested, ...others]}
              error={surnameMissing ? t("teamForm.error.memberSurname") : linkError}
            />
          </>
        )}
        <div className={styles.actions}>
          <Button type="submit" pending={link.isPending} disabled={surnameMissing || memberId === (climber.member?.id ?? "")}>
            {link.isPending ? t("climbers.link.saving") : t("climbers.link.save")}
          </Button>
        </div>
      </form>

      <form className={styles.section} onSubmit={onPasswordSubmit} noValidate>
        <h3>{t("team.manage.password")}</h3>
        <p className={styles.hint}>{t("climbers.passwordHint")}</p>
        <TextField
          label={t("teamForm.password", { min: MIN_PASSWORD_LENGTH })}
          value={password}
          onChange={setPasswordText}
          error={passwordSubmitted && !passwordValidation.ok ? t("teamForm.error.password") : undefined}
          autoComplete="off"
          required
        />
        {setPassword.error ? (
          <p role="alert" className={styles.formError}>
            {errorMessage(toErrorCode(setPassword.error))}
          </p>
        ) : null}
        {setPassword.isSuccess ? <output>{t("team.manage.passwordSet")}</output> : null}
        <div className={styles.actions}>
          <Button type="submit" pending={setPassword.isPending}>
            {setPassword.isPending ? t("team.manage.passwordSaving") : t("team.manage.passwordSave")}
          </Button>
        </div>
      </form>

      <form className={styles.section} onSubmit={onTeamSubmit} noValidate>
        <h3>{t("climbers.team.title")}</h3>
        <p className={styles.hint}>{t("climbers.team.hint")}</p>
        <SelectField
          label={t("teamForm.role")}
          placeholder={t("teamForm.rolePlaceholder")}
          value={role}
          onChange={(value) => {
            const parsed = teamRole.safeParse(value);
            setRole(parsed.success ? parsed.data : "");
          }}
          options={teamRole.options.map((option) => ({ value: option, label: t(teamRoleKey(option)) }))}
          error={addToTeam.error ? errorMessage(toErrorCode(addToTeam.error)) : undefined}
          required
        />
        <div className={styles.actions}>
          <Button type="submit" pending={addToTeam.isPending} disabled={role === ""}>
            {addToTeam.isPending ? t("teamForm.submitting") : t("teamForm.submit")}
          </Button>
        </div>
      </form>

      <div className={styles.section}>
        <h3>{t("climbers.archive.title")}</h3>
        <p className={styles.hint}>{t("climbers.archive.hint")}</p>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={onArchive}>
            {t("climbers.archive.button")}
          </Button>
        </div>
      </div>
    </div>
  );
};
