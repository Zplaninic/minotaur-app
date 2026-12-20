import { MIN_PASSWORD_LENGTH } from "@repo/shared";
import {
  emptyPasswordChangeDraft,
  toErrorCode,
  validatePasswordChange,
  type PasswordChangeDraft,
  type PasswordChangeFieldError,
} from "@repo/shared/client";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useChangePassword } from "../../api/auth";
import { Button } from "../../components/Button";
import { fieldStyles } from "../../components/fieldStyles";
import { Screen } from "../../components/Screen";
import { TextField } from "../../components/TextField";
import { type MessageKey, useMessages } from "../../lib/messages";
import { bodyLineHeight, borders, colors, fonts, fontSizes, minTouchSize, radii, spacing } from "../../theme/tokens";

const fieldErrorKeys: Record<PasswordChangeFieldError, MessageKey> = {
  currentPassword: "passwordForm.error.currentPassword",
  newPassword: "passwordForm.error.newPassword",
  mismatch: "passwordForm.error.mismatch",
};

// The logged-in member's own password. They stay logged in on this phone.
export const ChangePasswordScreen = () => {
  const { errorMessage, t } = useMessages();
  const changePassword = useChangePassword();
  const [draft, setDraft] = useState<PasswordChangeDraft>(emptyPasswordChangeDraft);
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [failedSubmits, setFailedSubmits] = useState(0);

  const validation = validatePasswordChange(draft);
  const fieldError = (field: keyof PasswordChangeDraft): string | undefined => {
    const code = submitted && !validation.ok ? validation.errors[field] : undefined;
    return code ? t(fieldErrorKeys[code]) : undefined;
  };

  // The screen checks every field first, so the only validation error the
  // server can still answer is a wrong current password.
  const serverCode = changePassword.error ? toErrorCode(changePassword.error) : undefined;
  const wrongCurrent = serverCode === "VALIDATION_ERROR";
  const formError =
    serverCode === "RATE_LIMITED"
      ? t("passwordForm.error.rateLimited")
      : serverCode && !wrongCurrent
        ? errorMessage(serverCode)
        : undefined;

  const setField = (field: keyof PasswordChangeDraft) => (value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    if (changePassword.isError || changePassword.isSuccess) {
      changePassword.reset();
    }
  };

  const onSave = () => {
    setSubmitted(true);
    if (validation.ok) {
      changePassword.mutate(validation.body, {
        onSuccess: () => {
          setDraft(emptyPasswordChangeDraft);
          setSubmitted(false);
        },
      });
    } else {
      setFailedSubmits((count) => count + 1);
    }
  };

  return (
    <Screen belowHeader failedSubmits={failedSubmits}>
      <Text style={styles.hint}>{t("passwordForm.hint")}</Text>
      <TextField
        label={t("passwordForm.current")}
        value={draft.currentPassword}
        onChangeText={setField("currentPassword")}
        error={wrongCurrent ? t("passwordForm.error.wrongCurrent") : fieldError("currentPassword")}
        secureTextEntry={!showPasswords}
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
      />
      <TextField
        label={t("passwordForm.new", { min: MIN_PASSWORD_LENGTH })}
        value={draft.newPassword}
        onChangeText={setField("newPassword")}
        error={fieldError("newPassword")}
        secureTextEntry={!showPasswords}
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <TextField
        label={t("passwordForm.again")}
        value={draft.newPasswordAgain}
        onChangeText={setField("newPasswordAgain")}
        error={fieldError("newPasswordAgain")}
        secureTextEntry={!showPasswords}
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <Pressable
        onPress={() => setShowPasswords((current) => !current)}
        accessibilityRole="switch"
        accessibilityLabel={t("passwordForm.show")}
        accessibilityState={{ checked: showPasswords }}
        style={styles.toggle}
      >
        <View style={[styles.box, showPasswords && styles.boxChecked]} />
        <Text style={fieldStyles.value}>{t("passwordForm.show")}</Text>
      </Pressable>

      {formError ? (
        <Text style={styles.formError} accessibilityLiveRegion="polite">
          {formError}
        </Text>
      ) : null}
      {changePassword.isSuccess ? (
        <Text style={styles.done} accessibilityLiveRegion="polite">
          {t("passwordForm.done")}
        </Text>
      ) : null}

      <Button
        label={changePassword.isPending ? t("passwordForm.submitting") : t("passwordForm.submit")}
        onPress={onSave}
        pending={changePassword.isPending}
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  hint: {
    color: colors.greenDark,
    fontFamily: fonts.bodyRegular,
    fontSize: fontSizes.sm,
    lineHeight: bodyLineHeight(fontSizes.sm),
  },
  toggle: {
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[2],
  },
  box: {
    width: spacing[4],
    height: spacing[4],
    borderRadius: spacing[1],
    borderWidth: borders.width,
    borderColor: colors.greenDark,
  },
  boxChecked: {
    backgroundColor: colors.greenDark,
  },
  formError: {
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: radii.md,
    overflow: "hidden",
    borderLeftWidth: spacing[1],
    borderLeftColor: colors.red,
    backgroundColor: colors.red10,
    color: colors.greenDark,
    fontFamily: fonts.bodyRegular,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
  },
  done: {
    color: colors.greenDark,
    fontFamily: fonts.bodySemibold,
    fontSize: fontSizes.md,
    lineHeight: bodyLineHeight(fontSizes.md),
  },
});
