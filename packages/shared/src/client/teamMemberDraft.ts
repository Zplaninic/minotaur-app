import {
  addTeamMemberBody,
  setUserPasswordBody,
  type AddTeamMemberBody,
  type SetUserPasswordBody,
  type TeamRole,
} from "../types/team.js";

// Form state for the add-to-team form: every field as the text the user typed.
// memberId is used for "existing"; name, surname and email for "new".
export type TeamMemberDraft = {
  kind: "existing" | "new";
  memberId: string;
  name: string;
  surname: string;
  email: string;
  role: TeamRole;
  password: string;
};

// Apps turn these codes into their own messages.
export type TeamMemberFieldError = "memberId" | "name" | "surname" | "email" | "password" | "invalid";

// Keyed by field: "memberId", "name", "surname", "email", "password".
export type TeamMemberFieldErrors = Partial<Record<string, TeamMemberFieldError>>;

export type TeamMemberDraftValidation =
  | { ok: true; body: AddTeamMemberBody }
  | { ok: false; errors: TeamMemberFieldErrors };

export const emptyTeamMemberDraft: TeamMemberDraft = {
  kind: "new",
  memberId: "",
  name: "",
  surname: "",
  email: "",
  role: "trainer",
  password: "",
};

const fieldErrors: Partial<Record<string, TeamMemberFieldError>> = {
  memberId: "memberId",
  name: "name",
  surname: "surname",
  email: "email",
  password: "password",
};

export const validateTeamMemberDraft = (draft: TeamMemberDraft): TeamMemberDraftValidation => {
  const { role, password } = draft;
  const result = addTeamMemberBody.safeParse(
    draft.kind === "existing"
      ? { kind: "existing", memberId: draft.memberId, role, password }
      : { kind: "new", name: draft.name, surname: draft.surname, email: draft.email, role, password },
  );
  if (result.success) {
    return { ok: true, body: result.data };
  }

  const errors: TeamMemberFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? "");
    errors[field] ??= fieldErrors[field] ?? "invalid";
  }
  return { ok: false, errors };
};

export type UserPasswordValidation = { ok: true; body: SetUserPasswordBody } | { ok: false; error: "password" };

// A password an admin sets for a team member or a climber.
export const validateUserPassword = (password: string): UserPasswordValidation => {
  const result = setUserPasswordBody.safeParse({ password });
  return result.success ? { ok: true, body: result.data } : { ok: false, error: "password" };
};
