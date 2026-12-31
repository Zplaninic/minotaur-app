import { z } from "zod";
import { id } from "./common.js";

const climberMember = z.object({ id, name: z.string(), surname: z.string().nullable() });

// id is the user's id. member is the club member the climber is linked to.
// suggestedMembers are unlinked members with the climber's email, for the
// admin to check and link.
export const climberResponse = z.object({
  id,
  name: z.string(),
  surname: z.string(),
  email: z.string(),
  member: climberMember.nullable(),
  suggestedMembers: z.array(climberMember),
  createdAt: z.iso.datetime(),
});
export type ClimberResponse = z.infer<typeof climberResponse>;

export const listClimbersResponse = z.object({
  items: z.array(climberResponse),
});
export type ListClimbersResponse = z.infer<typeof listClimbersResponse>;

// Climbers whose account was removed but whose name and email are still stored.
export const archivedClimberResponse = z.object({
  id,
  name: z.string(),
  surname: z.string(),
  email: z.string(),
  archivedAt: z.iso.datetime(),
});
export type ArchivedClimberResponse = z.infer<typeof archivedClimberResponse>;

export const listArchivedClimbersResponse = z.object({ items: z.array(archivedClimberResponse) });
export type ListArchivedClimbersResponse = z.infer<typeof listArchivedClimbersResponse>;

export const climberParams = z.object({ id });
export type ClimberParams = z.infer<typeof climberParams>;

// null unlinks the climber from their member.
export const linkClimberMemberBody = z.object({ memberId: id.nullable() });
export type LinkClimberMemberBody = z.infer<typeof linkClimberMemberBody>;
