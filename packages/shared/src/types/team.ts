import { z } from "zod";
import { LOGIN_ROLES } from "../auth/roles.js";
import { newPassword } from "./auth.js";
import { id } from "./common.js";
import { email, personName } from "./person.js";

// The team: the members who can log in.
export const teamRole = z.enum(LOGIN_ROLES);
export type TeamRole = z.infer<typeof teamRole>;

// Gives an existing member a login, or creates the member with one. Either
// way they log in with their member email and this password.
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
]);
export type AddTeamMemberBody = z.infer<typeof addTeamMemberBody>;

export const updateTeamMemberBody = z.object({ role: teamRole });
export type UpdateTeamMemberBody = z.infer<typeof updateTeamMemberBody>;

// A new password ends every session of the team member.
export const setTeamMemberPasswordBody = z.object({ password: newPassword });
export type SetTeamMemberPasswordBody = z.infer<typeof setTeamMemberPasswordBody>;

export const teamMemberParams = z.object({ id });
export type TeamMemberParams = z.infer<typeof teamMemberParams>;

// id is the member's id.
export const teamMemberResponse = z.object({
  id,
  name: z.string(),
  surname: z.string(),
  email: z.string().nullable(),
  role: teamRole,
});
export type TeamMemberResponse = z.infer<typeof teamMemberResponse>;

export const listTeamResponse = z.object({
  items: z.array(teamMemberResponse),
});
export type ListTeamResponse = z.infer<typeof listTeamResponse>;
