import { z } from "zod";
import { id } from "./common.js";
import { discountPercent, priceCents, sessionsPerWeek, subscriptionBilling, totalCents } from "./subscription.js";

// Attendance and payments count from this month on. Older records stay in the
// database but are not shown.
export const FIRST_MONTH = "2026-12";

// Any calendar month, YYYY-MM.
export const calendarMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

// A calendar month from FIRST_MONTH on. YYYY-MM strings sort like the months
// they stand for.
export const month = calendarMonth.refine((value) => value >= FIRST_MONTH, { message: `The first month is ${FIRST_MONTH}` });
export type Month = z.infer<typeof month>;

export const monthQuery = z.object({ month });
export type MonthQuery = z.infer<typeof monthQuery>;

export const createMonthSessionsBody = z.object({ month });
export type CreateMonthSessionsBody = z.infer<typeof createMonthSessionsBody>;

export const createTrainingSessionBody = z.object({ date: z.iso.date() });
export type CreateTrainingSessionBody = z.infer<typeof createTrainingSessionBody>;

export const trainingSessionResponse = z.object({
  id,
  date: z.iso.date(),
});
export type TrainingSessionResponse = z.infer<typeof trainingSessionResponse>;

// A member's subscription for one month. sessionsPerWeek and
// price are as they were when it was set; name is the subscription's current name.
export const monthMemberSubscription = z.object({
  id,
  name: z.string(),
  billing: subscriptionBilling,
  sessionsPerWeek: sessionsPerWeek.nullable(),
  price: priceCents,
  // Daily: the days the member attended in the month, in all their groups.
  // null for monthly.
  days: z.number().int().min(0).nullable(),
  // The member's discount for the month, taken off the amount. null when the
  // viewer may not see payments.
  discountPercent: discountPercent.nullable(),
  // What the month costs: the price, or for daily the price times the days,
  // less the discount.
  amount: totalCents,
});
export type MonthMemberSubscription = z.infer<typeof monthMemberSubscription>;

export const MAX_MONTH_COMMENT_LENGTH = 500;

// A trainer's note on a member for one month. Blank text means no comment.
export const monthComment = z
  .string()
  .trim()
  .max(MAX_MONTH_COMMENT_LENGTH)
  .transform((value) => (value === "" ? null : value));

export const attendanceMemberResponse = z.object({
  id,
  name: z.string(),
  surname: z.string().nullable(),
  attendedSessionIds: z.array(id),
  subscription: monthMemberSubscription.nullable(),
  // Whether the member paid all the month costs so far.
  paid: z.boolean(),
  // What they paid, also when it is only a part. null when nothing was marked paid.
  paidAmount: totalCents.nullable(),
  // Whether an admin decided this month need not be paid. null when the viewer
  // may not see payments; a waived month then shows as paid.
  waived: z.boolean().nullable(),
  // The same in all the member's groups, like paid.
  comment: z.string().nullable(),
  // New to the club, the same in all their groups.
  isNew: z.boolean(),
});
export type AttendanceMemberResponse = z.infer<typeof attendanceMemberResponse>;

// One group's month: its sessions by date, its current members by surname, name.
export const groupAttendanceResponse = z.object({
  sessions: z.array(trainingSessionResponse),
  members: z.array(attendanceMemberResponse),
});
export type GroupAttendanceResponse = z.infer<typeof groupAttendanceResponse>;

export const trainingSessionParams = z.object({ id, sessionId: id });
export type TrainingSessionParams = z.infer<typeof trainingSessionParams>;

export const attendanceParams = z.object({ id, sessionId: id, memberId: id });
export type AttendanceParams = z.infer<typeof attendanceParams>;

export const monthMemberParams = z.object({ id, month, memberId: id });
export type MonthMemberParams = z.infer<typeof monthMemberParams>;

// One member's month, whatever groups they were in.
export const memberMonthParams = z.object({ id, month });
export type MemberMonthParams = z.infer<typeof memberMonthParams>;

// joinGroup also makes the member a member of the group, not only of the month.
export const addMonthMemberBody = z.object({ joinGroup: z.boolean() });
export type AddMonthMemberBody = z.infer<typeof addMonthMemberBody>;

// null clears the member's subscription for the month.
export const setMonthSubscriptionBody = z.object({ subscriptionId: id.nullable() });
export type SetMonthSubscriptionBody = z.infer<typeof setMonthSubscriptionBody>;

export const setMonthPaidBody = z.object({ paid: z.boolean() });
export type SetMonthPaidBody = z.infer<typeof setMonthPaidBody>;

export const MAX_WAIVED_REASON_LENGTH = 200;

// The reason is kept only while the month is waived. Blank text means none.
export const setMonthWaivedBody = z.object({
  waived: z.boolean(),
  reason: z
    .string()
    .trim()
    .max(MAX_WAIVED_REASON_LENGTH)
    .transform((value) => (value === "" ? null : value))
    .nullable(),
});
export type SetMonthWaivedBody = z.input<typeof setMonthWaivedBody>;

// null or blank text clears the comment.
export const setMonthCommentBody = z.object({ comment: monthComment.nullable() });
export type SetMonthCommentBody = z.input<typeof setMonthCommentBody>;
