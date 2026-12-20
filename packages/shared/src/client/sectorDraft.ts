import { createHoldColorBody, type CreateHoldColorBody } from "../types/holdColor.js";
import { createSectorBody, type CreateSectorBody } from "../types/sector.js";

// Apps turn these codes into their own messages.
export type SectorFieldError = "name";

export type SectorDraftValidation = { ok: true; body: CreateSectorBody } | { ok: false; error: SectorFieldError };

export const validateSectorDraft = (name: string): SectorDraftValidation => {
  const result = createSectorBody.safeParse({ name });
  return result.success ? { ok: true, body: result.data } : { ok: false, error: "name" };
};

export type HoldColorDraft = { name: string; hex: string };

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
