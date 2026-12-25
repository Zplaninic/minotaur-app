import { z } from "zod";
import { STAFF_ROLES } from "../auth/roles.js";
import { newPassword } from "./auth.js";
import { id } from "./common.js";
import { email, personName } from "./person.js";

// The team: the users who run the club in the app.
export const teamRole = z.enum(STAFF_ROLES);
export type TeamRole = z.infer<typeof teamRole>;

// Adds a user to the team: a new account for an existing member (who logs in
// with the member's email and this password), a new person, or a climber who
// already has an account and keeps their password.
export const addTeamMemberBody = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("existing"), memberId: id, role: teamRole, password: newPassword }),
  z.object({
    kind: z.literal("new"),
    name: personName,
    surname: personName,
    email,
    role: teamRole,
    password: newPassword,
  }),
  z.object({ kind: z.literal("climber"), userId: id, role: teamRole }),
]);
export type AddTeamMemberBody = z.infer<typeof addTeamMemberBody>;

export const updateTeamMemberBody = z.object({ role: teamRole });
export type UpdateTeamMemberBody = z.infer<typeof updateTeamMemberBody>;

// A new password, set by an admin for a team member or a climber. It ends
// every session of that user.
export const setUserPasswordBody = z.object({ password: newPassword });
export type SetUserPasswordBody = z.infer<typeof setUserPasswordBody>;

export const teamMemberParams = z.object({ id });
export type TeamMemberParams = z.infer<typeof teamMemberParams>;

// id is the user's id.
export const teamMemberResponse = z.object({
  id,
  name: z.string(),
  surname: z.string(),
  email: z.string(),
  role: teamRole,
});
export type TeamMemberResponse = z.infer<typeof teamMemberResponse>;

export const listTeamResponse = z.object({
  items: z.array(teamMemberResponse),
});
export type ListTeamResponse = z.infer<typeof listTeamResponse>;
