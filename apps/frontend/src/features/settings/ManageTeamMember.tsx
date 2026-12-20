import { MIN_PASSWORD_LENGTH, teamRole, type TeamMemberResponse, type TeamRole } from "@repo/shared";
import { toErrorCode, validateTeamPassword } from "@repo/shared/client";
import { Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useSetTeamMemberPassword, useUpdateTeamMember } from "../../api/team";
import { Button } from "../../components/Button";
import { SelectField } from "../../components/SelectField";
import { TextField } from "../../components/TextField";
import { teamRoleKey, useMessages } from "../../lib/messages";
import styles from "./TeamForm.module.css";

type ManageTeamMemberProps = {
  member: TeamMemberResponse;
  // The logged-in admin: they set their own password, nothing else.
  isSelf: boolean;
  onClose: () => void;
  onRemove: () => void;
};

// One team member: their role, their password, and taking their access away.
export const ManageTeamMember = ({ member, isSelf, onClose, onRemove }: ManageTeamMemberProps) => {
  const { errorMessage, t } = useMessages();
  const updateRole = useUpdateTeamMember(member.id);
  const setPassword = useSetTeamMemberPassword(member.id, isSelf);
  const [role, setRole] = useState<TeamRole>(member.role);
  const [password, setPasswordText] = useState("");
  const [passwordSubmitted, setPasswordSubmitted] = useState(false);

  const passwordValidation = validateTeamPassword(password);
  const roleCode = updateRole.error ? toErrorCode(updateRole.error) : undefined;
  // The only conflict a role change can run into.
  const roleError = roleCode ? (roleCode === "CONFLICT" ? t("team.error.ownsGroups") : errorMessage(roleCode)) : undefined;

  const onRoleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateRole.mutate({ role }, { onSuccess: onClose });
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

  return (
    <div className={styles.form}>
      {isSelf ? <p className={styles.hint}>{t("team.manage.selfNote")}</p> : null}
      {isSelf ? null : (
        <form className={styles.section} onSubmit={onRoleSubmit} noValidate>
          <h3>{t("team.manage.role")}</h3>
          <SelectField
            label={t("teamForm.role")}
            placeholder={t("teamForm.rolePlaceholder")}
            value={role}
            onChange={(value) => {
              const parsed = teamRole.safeParse(value);
              if (parsed.success) {
                setRole(parsed.data);
              }
            }}
            options={teamRole.options.map((option) => ({ value: option, label: t(teamRoleKey(option)) }))}
            error={roleError}
            required
          />
          <div className={styles.actions}>
            <Button type="submit" pending={updateRole.isPending} disabled={role === member.role}>
              {updateRole.isPending ? t("team.manage.roleSaving") : t("team.manage.roleSave")}
            </Button>
          </div>
        </form>
      )}

      <form className={styles.section} onSubmit={onPasswordSubmit} noValidate>
        <h3>{t("team.manage.password")}</h3>
        <p className={styles.hint}>{t(isSelf ? "team.manage.passwordHintSelf" : "team.manage.passwordHint")}</p>
        {isSelf ? (
          <p className={styles.hint}>
            <Link to="/account" onClick={onClose}>
              {t("team.manage.accountLink")}
            </Link>
          </p>
        ) : null}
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

      {isSelf ? null : (
        <div className={styles.section}>
          <h3>{t("team.manage.remove")}</h3>
          <p className={styles.hint}>{t("team.manage.removeHint")}</p>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={onRemove}>
              {t("team.manage.removeButton")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
