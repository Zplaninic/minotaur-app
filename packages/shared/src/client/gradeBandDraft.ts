import { createGradeBandBody, type CreateGradeBandBody } from "../types/gradeBand.js";

// Grades are "" while none is chosen.
export type GradeBandDraft = { name: string; hex: string; gradeFrom: string; gradeTo: string };

// Apps turn these codes into their own messages.
export type GradeBandFieldError = "name" | "hex" | "gradeFrom" | "gradeTo";

export type GradeBandFieldErrors = Partial<Record<keyof GradeBandDraft, GradeBandFieldError>>;

export type GradeBandDraftValidation =
  | { ok: true; body: CreateGradeBandBody }
  | { ok: false; errors: GradeBandFieldErrors };

const fields = ["name", "hex", "gradeFrom", "gradeTo"] as const;
const isField = (field: unknown): field is (typeof fields)[number] => fields.some((known) => known === field);

export const validateGradeBandDraft = (draft: GradeBandDraft): GradeBandDraftValidation => {
  const result = createGradeBandBody.safeParse(draft);
  if (result.success) {
    return { ok: true, body: result.data };
  }
  const errors: GradeBandFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (isField(field)) {
      errors[field] ??= field;
    }
  }
  return { ok: false, errors };
};
