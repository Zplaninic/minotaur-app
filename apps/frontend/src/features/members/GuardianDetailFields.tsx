import type { GuardianDraft } from "@repo/shared/client";
import { TextField } from "../../components/TextField";
import { useMessages } from "../../lib/messages";
import { pasteFullName } from "../../lib/pasteFullName";
import styles from "./MemberForm.module.css";

type GuardianDetailFieldsProps = {
  guardian: GuardianDraft;
  onChange: (changes: Partial<GuardianDraft>) => void;
  errorFor: (field: string) => string | undefined;
};

// A guardian's name and contact, for a new guardian or an existing one being edited.
export const GuardianDetailFields = ({ guardian, onChange, errorFor }: GuardianDetailFieldsProps) => {
  const { t } = useMessages();
  return (
    <div className={styles.grid}>
      <TextField
        label={t("memberForm.name")}
        value={guardian.name}
        onChange={(name) => onChange({ name })}
        onPaste={pasteFullName(guardian.surname, onChange)}
        error={errorFor("name")}
        autoComplete="off"
        required
      />
      <TextField
        label={t("memberForm.surname")}
        value={guardian.surname}
        onChange={(surname) => onChange({ surname })}
        error={errorFor("surname")}
        autoComplete="off"
        optional
      />
      <TextField
        label={t("memberForm.email")}
        type="email"
        value={guardian.email}
        onChange={(email) => onChange({ email })}
        error={errorFor("email")}
        autoComplete="off"
        optional
      />
      <TextField
        label={t("memberForm.phone")}
        type="tel"
        inputMode="tel"
        value={guardian.phone}
        onChange={(phone) => onChange({ phone })}
        error={errorFor("phone")}
        autoComplete="off"
        optional
      />
    </div>
  );
};
