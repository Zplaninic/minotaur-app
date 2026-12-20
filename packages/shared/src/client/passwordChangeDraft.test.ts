import { describe, expect, it } from "vitest";
import { emptyPasswordChangeDraft, validatePasswordChange } from "./passwordChangeDraft.js";

const currentPassword = "my old password";
const newPassword = "a long enough password";

describe("validatePasswordChange", () => {
  it("sends the current and the new password, not the repeat", () => {
    expect(validatePasswordChange({ currentPassword, newPassword, newPasswordAgain: newPassword })).toEqual({
      ok: true,
      body: { currentPassword, newPassword },
    });
  });

  it("reports every missing or invalid field", () => {
    expect(validatePasswordChange({ ...emptyPasswordChangeDraft, newPassword: "short" })).toEqual({
      ok: false,
      errors: { currentPassword: "currentPassword", newPassword: "newPassword", newPasswordAgain: "mismatch" },
    });
  });

  it("refuses a repeat that differs from the new password", () => {
    expect(
      validatePasswordChange({ currentPassword, newPassword, newPasswordAgain: `${newPassword}!` }),
    ).toEqual({ ok: false, errors: { newPasswordAgain: "mismatch" } });
  });
});
