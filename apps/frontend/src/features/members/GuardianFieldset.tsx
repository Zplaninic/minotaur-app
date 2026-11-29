import type { ListedGuardianResponse } from "@repo/shared";
import {
  newGuardianDraft,
  otherMembersOfGuardian,
  withExistingGuardian,
  type GuardianDraft,
} from "@repo/shared/client";
import { Button } from "../../components/Button";
import { LoadingState } from "../../components/LoadingState";
import { SelectField } from "../../components/SelectField";
import { formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { GuardianDetailFields } from "./GuardianDetailFields";
import styles from "./MemberForm.module.css";

type GuardianFieldsetProps = {
  index: number;
  guardian: GuardianDraft;
  onChange: (guardian: GuardianDraft) => void;
  onRemove: () => void;
  errorFor: (field: string) => string | undefined;
  existingGuardians: readonly ListedGuardianResponse[] | undefined;
  existingState: "loading" | "error" | "ready";
  // The member being edited; undefined while adding a new one.
  memberId: string | undefined;
};

export const GuardianFieldset = ({
  index,
  guardian,
  onChange,
  onRemove,
  errorFor,
  existingGuardians,
  existingState,
  memberId,
}: GuardianFieldsetProps) => {
  const { t } = useMessages();
  const number = index + 1;
  const update = (changes: Partial<GuardianDraft>) => onChange({ ...guardian, ...changes });
  // A new guardian does not start with the details of the existing one that was chosen.
  const setKind = (kind: GuardianDraft["kind"]) =>
    onChange(kind === "new" && guardian.guardianId !== "" ? newGuardianDraft(guardian.key) : { ...guardian, kind });

  const chosen = existingGuardians?.find((existing) => existing.id === guardian.guardianId);
  const sharedWith = chosen ? otherMembersOfGuardian(chosen, memberId) : [];

  return (
    <fieldset className={styles.guardian}>
      <legend className={styles.guardianLegend}>{t("memberForm.guardianNumber", { number })}</legend>

      <div className={styles.kindRow}>
        {(["new", "existing"] as const).map((kind) => (
          <label key={kind} className={styles.kind}>
            <input
              type="radio"
              name={`guardian-kind-${guardian.key}`}
              value={kind}
              checked={guardian.kind === kind}
              onChange={() => setKind(kind)}
            />
            {t(kind === "new" ? "memberForm.guardianNew" : "memberForm.guardianExisting")}
          </label>
        ))}
      </div>

      {guardian.kind === "existing" ? (
        <>
          {existingState === "loading" ? (
            <LoadingState label={t("memberForm.guardiansLoading")} />
          ) : existingState === "error" || !existingGuardians ? null : existingGuardians.length === 0 ? (
            <p>{t("memberForm.guardiansEmpty")}</p>
          ) : (
            <SelectField
              label={t("memberForm.guardianPick")}
              placeholder={t("memberForm.guardianPlaceholder")}
              value={guardian.guardianId}
              onChange={(guardianId) =>
                onChange(
                  withExistingGuardian(
                    guardian,
                    existingGuardians.find((existing) => existing.id === guardianId),
                  ),
                )
              }
              options={existingGuardians.map((existing) => ({ value: existing.id, label: formatPersonName(existing) }))}
              error={errorFor("guardianId")}
              required
            />
          )}
          {guardian.guardianId !== "" ? (
            <>
              <GuardianDetailFields guardian={guardian} onChange={update} errorFor={errorFor} />
              {sharedWith.length > 0 ? (
                <p className={styles.hint}>
                  {t("memberForm.guardianShared", { names: sharedWith.map(formatPersonName).join(", ") })}
                </p>
              ) : null}
            </>
          ) : null}
        </>
      ) : (
        <GuardianDetailFields guardian={guardian} onChange={update} errorFor={errorFor} />
      )}

      <div>
        <Button variant="secondary" onClick={onRemove}>
          {t("memberForm.guardianRemove", { number })}
        </Button>
      </div>
    </fieldset>
  );
};
