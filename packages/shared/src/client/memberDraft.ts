import {
  ADULT_AGE,
  createMemberBody,
  type CreateMemberBody,
  type CreateMemberInput,
  type MemberResponse,
} from "../types/member.js";
import type { GuardianResponse, ListedGuardianResponse } from "../types/guardian.js";
import { ageOn, toIsoDate } from "./age.js";

// Form state for the add-member form: every field as the text the user typed.
// An existing guardian carries its details too, so they can be edited.
export type GuardianDraft = {
  key: string;
  kind: "new" | "existing";
  guardianId: string;
  name: string;
  surname: string;
  email: string;
  phone: string;
};

export type MemberDraft = {
  name: string;
  surname: string;
  birthday: string;
  taxNumber: string;
  email: string;
  phone: string;
  guardians: GuardianDraft[];
};

// Apps turn these codes into their own messages.
export type MemberFieldError =
  | "name"
  | "surname"
  | "birthday"
  | "taxNumber"
  | "email"
  | "phone"
  | "guardian"
  | "guardianDuplicate"
  | "guardianRequired"
  | "invalid";

// Keyed by field path, e.g. "name", "guardians", "guardians.0.email".
export type MemberFieldErrors = Partial<Record<string, MemberFieldError>>;

export type MemberDraftValidation = { ok: true; body: CreateMemberBody } | { ok: false; errors: MemberFieldErrors };

export const emptyMemberDraft: MemberDraft = {
  name: "",
  surname: "",
  birthday: "",
  taxNumber: "",
  email: "",
  phone: "",
  guardians: [],
};

export const newGuardianDraft = (key: string): GuardianDraft => ({
  key,
  kind: "new",
  guardianId: "",
  name: "",
  surname: "",
  email: "",
  phone: "",
});

const optional = (value: string): string | undefined => (value.trim() === "" ? undefined : value);

const guardianDetails = (guardian: GuardianDraft) => ({
  name: guardian.name,
  surname: optional(guardian.surname),
  email: optional(guardian.email),
  phone: optional(guardian.phone),
});

// The draft of an existing guardian, with that guardian's details to edit.
// Without a guardian the choice is cleared.
export const withExistingGuardian = (draft: GuardianDraft, guardian: GuardianResponse | undefined): GuardianDraft => ({
  ...draft,
  kind: "existing",
  guardianId: guardian?.id ?? "",
  name: guardian?.name ?? "",
  surname: guardian?.surname ?? "",
  email: guardian?.email ?? "",
  phone: guardian?.phone ?? "",
});

// The other members a guardian's details show for, besides the one being edited.
export const otherMembersOfGuardian = (
  guardian: ListedGuardianResponse,
  memberId: string | undefined,
): ListedGuardianResponse["members"] => guardian.members.filter((member) => member.id !== memberId);

export const toCreateMemberInput = (draft: MemberDraft): CreateMemberInput => ({
  name: draft.name,
  surname: draft.surname,
  birthday: optional(draft.birthday),
  taxNumber: optional(draft.taxNumber),
  email: optional(draft.email),
  phone: optional(draft.phone),
  guardians: draft.guardians.map((guardian) =>
    guardian.kind === "existing"
      ? { kind: "existing", guardianId: guardian.guardianId, details: guardianDetails(guardian) }
      : { kind: "new", ...guardianDetails(guardian) },
  ),
});

const fieldErrors: Partial<Record<string, MemberFieldError>> = {
  name: "name",
  surname: "surname",
  birthday: "birthday",
  taxNumber: "taxNumber",
  email: "email",
  phone: "phone",
  guardianId: "guardian",
  guardians: "guardianDuplicate",
};

const errorForPath = (path: readonly PropertyKey[]): MemberFieldError => {
  const field = path.at(-1);
  return (typeof field === "string" ? fieldErrors[field] : undefined) ?? "invalid";
};

export type MemberDraftRules = {
  // Set for members who log in: their email is their login name.
  emailRequired?: boolean;
};

export const validateMemberDraft = (
  draft: MemberDraft,
  today: Date,
  rules: MemberDraftRules = {},
): MemberDraftValidation => {
  const result = createMemberBody.safeParse(toCreateMemberInput(draft));
  const errors: MemberFieldErrors = {};

  if (!result.success) {
    for (const issue of result.error.issues) {
      // An existing guardian's fields sit under "details"; the form shows them like a new one's.
      const key = issue.path.map(String).filter((part) => part !== "details").join(".");
      errors[key] ??= errorForPath(issue.path);
    }
  }

  // ISO dates sort like the days they stand for.
  if (errors["birthday"] === undefined && draft.birthday > toIsoDate(today)) {
    errors["birthday"] = "birthday";
  }
  if (rules.emailRequired && draft.email.trim() === "") {
    errors["email"] ??= "email";
  }

  const birthdayValid = errors["birthday"] === undefined && draft.birthday !== "";
  if (birthdayValid && draft.guardians.length === 0 && ageOn(draft.birthday, today) < ADULT_AGE) {
    errors["guardians"] ??= "guardianRequired";
  }

  return result.success && Object.keys(errors).length === 0 ? { ok: true, body: result.data } : { ok: false, errors };
};

// The edit form starts from the member as it is; its guardians are existing ones.
export const memberDraftFrom = (member: MemberResponse): MemberDraft => ({
  name: member.name,
  surname: member.surname,
  birthday: member.birthday ?? "",
  taxNumber: member.taxNumber ?? "",
  email: member.email ?? "",
  phone: member.phone ?? "",
  guardians: member.guardians.map((guardian) => withExistingGuardian(newGuardianDraft(guardian.id), guardian)),
});
