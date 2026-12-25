import { createHoldColorBody, type CreateHoldColorBody } from "../types/holdColor.js";

export type HoldColorDraft = { name: string; hex: string };

// Apps turn these codes into their own messages.
export type HoldColorFieldError = "name" | "hex";

// Keyed by field: "name", "hex".
export type HoldColorFieldErrors = Partial<Record<keyof HoldColorDraft, HoldColorFieldError>>;

export type HoldColorDraftValidation =
  | { ok: true; body: CreateHoldColorBody }
  | { ok: false; errors: HoldColorFieldErrors };

export const validateHoldColorDraft = (draft: HoldColorDraft): HoldColorDraftValidation => {
  const result = createHoldColorBody.safeParse(draft);
  if (result.success) {
    return { ok: true, body: result.data };
  }
  const errors: HoldColorFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (field === "name" || field === "hex") {
      errors[field] ??= field;
    }
  }
  return { ok: false, errors };
};
