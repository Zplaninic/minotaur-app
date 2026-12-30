import { z } from "zod";
import { month } from "./attendance.js";
import { id } from "./common.js";

// Which members to collect emails for. With a groupId, only those on the
// group's roster in the month the filter is about.
// all: on the month's roster. unpaid: counted as unpaid in the month's summary.
// overdue: a past month is unpaid, so it takes no month of its own.
export const memberEmailsQuery = z.discriminatedUnion("payment", [
  z.object({ payment: z.literal("all"), month, groupId: id.optional() }),
  z.object({ payment: z.literal("unpaid"), month, groupId: id.optional() }),
  z.strictObject({ payment: z.literal("overdue"), groupId: id.optional() }),
]);
export type MemberEmailsQuery = z.infer<typeof memberEmailsQuery>;

export const memberEmailsResponse = z.object({
  // Members the filters match, with or without an email.
  memberCount: z.number().int().min(0),
  // Their guardians' emails, or their own when no guardian has one. Lower
  // case, each once, in alphabetical order.
  emails: z.array(z.string()),
  // By name.
  membersWithoutEmail: z.array(z.object({ id, name: z.string(), surname: z.string().nullable() })),
});
export type MemberEmailsResponse = z.infer<typeof memberEmailsResponse>;
