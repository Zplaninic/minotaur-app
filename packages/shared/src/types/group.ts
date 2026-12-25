import { z } from "zod";
import { id } from "./common.js";
import { memberResponse } from "./member.js";
import type { UserRole } from "./user.js";

// In week order. Mirrored by the Postgres enum weekday.
export const weekday = z.enum(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]);
export type Weekday = z.infer<typeof weekday>;

// The role a group's owner must have.
export const GROUP_OWNER_ROLE = "trainer" satisfies UserRole;

// Whether a member may train in groups: everyone but the team. Members
// without an account and climbers may.
export const canTrainInGroups = (member: { user: { role: UserRole } | null }): boolean =>
  member.user === null || member.user.role === "climber";

// Wall-clock time at the gym, 24-hour HH:mm. Not tied to a date or a time zone.
export const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export type TimeOfDay = z.infer<typeof timeOfDay>;

export const MAX_GROUP_AGE = 99;

// An age in whole years, as a bound of a group's age range.
export const groupAge = z.number().int().min(0).max(MAX_GROUP_AGE);

export const MAX_GROUP_MEMBERS = 999;

// A group's member limit. The limit is soft: a group may go over it.
export const groupMaxMembers = z.number().int().min(1).max(MAX_GROUP_MEMBERS);

export const createGroupBody = z
  .object({
    ownerId: id,
    days: z
      .array(weekday)
      .min(1)
      .refine((days) => new Set(days).size === days.length, { message: "The same day is listed twice" }),
    from: timeOfDay,
    to: timeOfDay,
    // Either end of the age range may be left open. Left out means no bound.
    ageFrom: groupAge.nullable().default(null),
    ageTo: groupAge.nullable().default(null),
    // Left out means no limit.
    maxMembers: groupMaxMembers.nullable().default(null),
  })
  // HH:mm strings sort like the times they stand for.
  .refine((group) => group.from < group.to, { path: ["to"], message: "The end must be after the start" })
  .refine((group) => group.ageFrom === null || group.ageTo === null || group.ageFrom <= group.ageTo, {
    path: ["ageTo"],
    message: "The upper age must not be below the lower age",
  });
export type CreateGroupBody = z.infer<typeof createGroupBody>;

// Replaces the whole group.
export const updateGroupBody = createGroupBody;
export type UpdateGroupBody = z.infer<typeof updateGroupBody>;

// id is the owner's user id.
export const groupOwnerResponse = z.object({
  id,
  name: z.string(),
  surname: z.string(),
});
export type GroupOwnerResponse = z.infer<typeof groupOwnerResponse>;

export const groupResponse = z.object({
  id,
  owner: groupOwnerResponse,
  days: z.array(weekday),
  from: timeOfDay,
  to: timeOfDay,
  ageFrom: groupAge.nullable(),
  ageTo: groupAge.nullable(),
  maxMembers: groupMaxMembers.nullable(),
  memberCount: z.number().int().min(0),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type GroupResponse = z.infer<typeof groupResponse>;

export const listGroupsResponse = z.object({
  items: z.array(groupResponse),
});
export type ListGroupsResponse = z.infer<typeof listGroupsResponse>;

export const groupParams = z.object({ id });
export type GroupParams = z.infer<typeof groupParams>;

export const groupMemberParams = z.object({ id, memberId: id });
export type GroupMemberParams = z.infer<typeof groupMemberParams>;

export const groupMemberResponse = memberResponse.pick({
  id: true,
  name: true,
  surname: true,
  birthday: true,
  email: true,
  phone: true,
  guardians: true,
  isNew: true,
});
export type GroupMemberResponse = z.infer<typeof groupMemberResponse>;

export const listGroupMembersResponse = z.object({
  items: z.array(groupMemberResponse),
});
export type ListGroupMembersResponse = z.infer<typeof listGroupMembersResponse>;
