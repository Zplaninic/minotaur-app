import { changePasswordBody, type ChangePasswordBody } from "../types/auth.js";

// Form state for changing your own password. newPasswordAgain is only
// compared here and never sent.
export type PasswordChangeDraft = {
  currentPassword: string;
  newPassword: string;
  newPasswordAgain: string;
};

export const emptyPasswordChangeDraft: PasswordChangeDraft = {
  currentPassword: "",
  newPassword: "",
  newPasswordAgain: "",
};

// Apps turn these codes into their own messages. "mismatch" is on
// newPasswordAgain when it differs from newPassword.
export type PasswordChangeFieldError = "currentPassword" | "newPassword" | "mismatch";

export type PasswordChangeFieldErrors = Partial<Record<keyof PasswordChangeDraft, PasswordChangeFieldError>>;

export type PasswordChangeValidation =
  | { ok: true; body: ChangePasswordBody }
  | { ok: false; errors: PasswordChangeFieldErrors };

export const validatePasswordChange = (draft: PasswordChangeDraft): PasswordChangeValidation => {
  const result = changePasswordBody.safeParse({
    currentPassword: draft.currentPassword,
    newPassword: draft.newPassword,
  });
  const errors: PasswordChangeFieldErrors = {};
  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0];
      if (field === "currentPassword" || field === "newPassword") {
        errors[field] ??= field;
      }
    }
  }
  if (draft.newPasswordAgain !== draft.newPassword) {
    errors.newPasswordAgain = "mismatch";
  }
  return result.success && errors.newPasswordAgain === undefined
    ? { ok: true, body: result.data }
    : { ok: false, errors };
};
