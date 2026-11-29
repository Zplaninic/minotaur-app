import { z } from "zod";
import { month, monthMemberSubscription } from "./attendance.js";
import { groupResponse } from "./group.js";

const count = z.number().int().min(0);

// Enough of a group to name it. archived groups are kept for history and have no page.
export const memberHistoryGroup = groupResponse
  .pick({ id: true, owner: true, days: true, from: true, to: true, ageFrom: true, ageTo: true })
  .extend({ archived: z.boolean() });
export type MemberHistoryGroup = z.infer<typeof memberHistoryGroup>;

// One month of a member: the subscription and payment, shared by all their
// groups, and per group how many of its sessions they attended.
export const memberHistoryMonth = z.object({
  month,
  subscription: monthMemberSubscription.nullable(),
  paid: z.boolean(),
  comment: z.string().nullable(),
  groups: z.array(z.object({ group: memberHistoryGroup, sessions: count, attended: count })),
});
export type MemberHistoryMonth = z.infer<typeof memberHistoryMonth>;

export const memberHistoryResponse = z.object({
  // The groups the member trains in now.
  groups: z.array(memberHistoryGroup),
  // Newest first.
  months: z.array(memberHistoryMonth),
});
export type MemberHistoryResponse = z.infer<typeof memberHistoryResponse>;
