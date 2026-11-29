import type { GuardianDraft } from "@repo/shared/client";
import { TextField } from "../../components/TextField";
import { useMessages } from "../../lib/messages";

type GuardianDetailFieldsProps = {
  guardian: GuardianDraft;
  onChange: (changes: Partial<GuardianDraft>) => void;
  errorFor: (field: string) => string | undefined;
};

// A guardian's name and contact, for a new guardian or an existing one being edited.
export const GuardianDetailFields = ({ guardian, onChange, errorFor }: GuardianDetailFieldsProps) => {
  const { t } = useMessages();
  return (
    <>
      <TextField
        label={t("memberForm.name")}
        value={guardian.name}
        onChangeText={(name) => onChange({ name })}
        error={errorFor("name")}
        autoCapitalize="words"
      />
      <TextField
        label={t("memberForm.surname")}
        value={guardian.surname}
        onChangeText={(surname) => onChange({ surname })}
        error={errorFor("surname")}
        autoCapitalize="words"
        optional
      />
      <TextField
        label={t("memberForm.email")}
        value={guardian.email}
        onChangeText={(email) => onChange({ email })}
        error={errorFor("email")}
        keyboardType="email-address"
        autoCapitalize="none"
        optional
      />
      <TextField
        label={t("memberForm.phone")}
        value={guardian.phone}
        onChangeText={(phone) => onChange({ phone })}
        error={errorFor("phone")}
        keyboardType="phone-pad"
        optional
      />
    </>
  );
};
