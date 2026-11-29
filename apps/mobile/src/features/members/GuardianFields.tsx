import type { ListedGuardianResponse } from "@repo/shared";
import {
  newGuardianDraft,
  otherMembersOfGuardian,
  withExistingGuardian,
  type GuardianDraft,
} from "@repo/shared/client";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { fieldStyles } from "../../components/fieldStyles";
import { OptionList } from "../../components/OptionList";
import { formatPersonName } from "../../lib/format";
import { useMessages } from "../../lib/messages";
import { borders, colors, fonts, fontSizes, headingLineHeight, radii, spacing } from "../../theme/tokens";
import { ExistingGuardianPicker } from "./ExistingGuardianPicker";
import { GuardianDetailFields } from "./GuardianDetailFields";

type GuardianFieldsProps = {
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

export const GuardianFields = ({
  index,
  guardian,
  onChange,
  onRemove,
  errorFor,
  existingGuardians,
  existingState,
  memberId,
}: GuardianFieldsProps) => {
  const { t } = useMessages();
  const number = index + 1;
  const update = (changes: Partial<GuardianDraft>) => onChange({ ...guardian, ...changes });
  // A new guardian does not start with the details of the existing one that was chosen.
  const setKind = (kind: GuardianDraft["kind"]) =>
    onChange(kind === "new" && guardian.guardianId !== "" ? newGuardianDraft(guardian.key) : { ...guardian, kind });

  const chosen = existingGuardians?.find((candidate) => candidate.id === guardian.guardianId);
  const sharedWith = chosen ? otherMembersOfGuardian(chosen, memberId) : [];

  const existing = () => {
    if (existingState === "loading") {
      return <Text style={fieldStyles.value}>{t("memberForm.guardiansLoading")}</Text>;
    }
    if (existingState === "error" || !existingGuardians) {
      return null;
    }
    if (existingGuardians.length === 0) {
      return <Text style={fieldStyles.value}>{t("memberForm.guardiansEmpty")}</Text>;
    }
    return (
      <ExistingGuardianPicker
        guardians={existingGuardians}
        selectedId={guardian.guardianId}
        onSelect={(guardianId) =>
          onChange(
            withExistingGuardian(
              guardian,
              existingGuardians.find((candidate) => candidate.id === guardianId),
            ),
          )
        }
        error={errorFor("guardianId")}
      />
    );
  };

  return (
    <View style={styles.guardian}>
      <Text accessibilityRole="header" style={styles.title}>
        {t("memberForm.guardianNumber", { number })}
      </Text>
      <OptionList
        label={t("memberForm.guardianKind", { number })}
        options={[
          { value: "new", label: t("memberForm.guardianNew") },
          { value: "existing", label: t("memberForm.guardianExisting") },
        ]}
        selected={guardian.kind}
        onSelect={(kind) => setKind(kind === "existing" ? "existing" : "new")}
      />
      {guardian.kind === "existing" ? (
        <>
          {existing()}
          {guardian.guardianId !== "" ? (
            <>
              <GuardianDetailFields guardian={guardian} onChange={update} errorFor={errorFor} />
              {sharedWith.length > 0 ? (
                <Text style={fieldStyles.hint}>
                  {t("memberForm.guardianShared", { names: sharedWith.map(formatPersonName).join(", ") })}
                </Text>
              ) : null}
            </>
          ) : null}
        </>
      ) : (
        <GuardianDetailFields guardian={guardian} onChange={update} errorFor={errorFor} />
      )}
      <Button label={t("memberForm.guardianRemove", { number })} variant="secondary" onPress={onRemove} />
    </View>
  );
};

const styles = StyleSheet.create({
  guardian: {
    gap: spacing[4],
    padding: spacing[4],
    borderWidth: borders.width,
    borderColor: colors.greenDark20,
    borderRadius: radii.lg,
    backgroundColor: colors.beige10,
  },
  title: {
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
    fontSize: fontSizes.md,
    lineHeight: headingLineHeight(fontSizes.md),
  },
});
