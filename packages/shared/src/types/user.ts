import { z } from "zod";
import { id } from "./common.js";

// What a user may do in the app. Mirrored by the Postgres enum user_role.
// climber: anyone who signed up with the gym's link; trainer and admin: staff.
export const userRole = z.enum(["climber", "trainer", "admin"]);
export type UserRole = z.infer<typeof userRole>;

// The user a member is linked to, as the member's data shows it.
export const memberUserResponse = z.object({
  id,
  role: userRole,
});
export type MemberUserResponse = z.infer<typeof memberUserResponse>;
