import { z } from "zod";
import { id, paginatedResponse, paginationQuery } from "./common.js";
import { discountResponse } from "./discount.js";
import { createGuardianBody, guardianResponse } from "./guardian.js";
import { email, personName, phone } from "./person.js";
import { totalCents } from "./subscription.js";
import { memberUserResponse } from "./user.js";

// Members younger than this need at least one guardian.
export const ADULT_AGE = 18;

// Nobody alive was born before this; it also keeps typos like year 0202 out.
export const MIN_BIRTHDAY = "1900-01-01";

// A calendar date, YYYY-MM-DD. ISO dates sort like the days they stand for.
// That it is not in the future is checked against today, by the form and the backend.
export const birthday = z.iso
  .date()
  .refine((value) => value >= MIN_BIRTHDAY, { message: `The earliest birthday is ${MIN_BIRTHDAY}` });

// Croatian OIB format: 11 digits. The checksum is not verified.
export const taxNumber = z.string().trim().regex(/^\d{11}$/);

// details replace an existing guardian's fields: a missing surname, email or
// phone is cleared. The guardian is one record, so this shows for every member
// they are guardian of.
export const memberGuardianInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("existing"), guardianId: id, details: createGuardianBody.optional() }),
  createGuardianBody.extend({ kind: z.literal("new") }),
]);
export type MemberGuardianInput = z.infer<typeof memberGuardianInput>;

// The new member joins the org of whoever is logged in.
export const createMemberBody = z.object({
  name: personName,
  // Required for a member with an account; the backend checks it.
  surname: personName.optional(),
  birthday: birthday.optional(),
  taxNumber: taxNumber.optional(),
  email: email.optional(),
  phone: phone.optional(),
  guardians: z
    .array(memberGuardianInput)
    .default([])
    .refine(
      (guardians) => {
        const existingIds = guardians.flatMap((guardian) => (guardian.kind === "existing" ? [guardian.guardianId] : []));
        return new Set(existingIds).size === existingIds.length;
      },
      { message: "The same guardian is listed twice" },
    ),
});
export type CreateMemberBody = z.infer<typeof createMemberBody>;
export type CreateMemberInput = z.input<typeof createMemberBody>;

// Replaces a member's editable fields: a missing surname, birthday, OIB, email or
// phone is cleared, and the guardian list becomes exactly this one.
export const updateMemberBody = createMemberBody;
export type UpdateMemberBody = z.infer<typeof updateMemberBody>;

export const memberParams = z.object({ id });
export type MemberParams = z.infer<typeof memberParams>;

// Sets or removes the "New" badge, shown in groups and on attendance.
export const setMemberNewBody = z.object({ isNew: z.boolean() });
export type SetMemberNewBody = z.infer<typeof setMemberNewBody>;

// The saved discount a member has. For admins only, so it is not in memberResponse.
export const memberDiscountResponse = z.object({
  discount: discountResponse.pick({ id: true, name: true, percent: true }).nullable(),
});
export type MemberDiscountResponse = z.infer<typeof memberDiscountResponse>;

// null takes the discount away. Also changes the current month, paid or not,
// and later months.
export const setMemberDiscountBody = z.object({ discountId: id.nullable() });
export type SetMemberDiscountBody = z.infer<typeof setMemberDiscountBody>;

export const memberResponse = z.object({
  id,
  orgId: id,
  name: z.string(),
  surname: z.string().nullable(),
  birthday: z.iso.date().nullable(),
  taxNumber: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  guardians: z.array(guardianResponse),
  // The member's account in the app, if they have one.
  user: memberUserResponse.nullable(),
  // New to the club: came in through an enrollment, or marked by hand.
  isNew: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type MemberResponse = z.infer<typeof memberResponse>;

// Longest search the members list accepts.
export const MAX_MEMBER_SEARCH_LENGTH = 100;

export const listMembersQuery = paginationQuery.extend({
  // Every word must appear in the name, surname or email, ignoring case.
  // Blank means no search.
  search: z.string().trim().max(MAX_MEMBER_SEARCH_LENGTH).optional(),
  // Only members with a past month that has a subscription and is not paid.
  unpaid: z.stringbool().optional(),
});
export type ListMembersQuery = z.infer<typeof listMembersQuery>;

export const listMembersResponse = paginatedResponse(memberResponse);
export type ListMembersResponse = z.infer<typeof listMembersResponse>;

// An archived member whose personal data was not erased yet. For admins only.
export const archivedMemberResponse = z.object({
  id,
  name: z.string(),
  surname: z.string().nullable(),
  archivedAt: z.iso.datetime(),
  // What they still owe, and whether they can log in. Either one must be
  // settled before their data can be erased.
  owed: totalCents,
  hasAccount: z.boolean(),
});
export type ArchivedMemberResponse = z.infer<typeof archivedMemberResponse>;

export const listArchivedMembersResponse = z.object({ items: z.array(archivedMemberResponse) });
export type ListArchivedMembersResponse = z.infer<typeof listArchivedMembersResponse>;
