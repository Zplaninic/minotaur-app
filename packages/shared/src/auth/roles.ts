import type { UserRole } from "../types/user.js";

// The roles of the team, the staff who run the club in the app.
export const STAFF_ROLES = ["trainer", "admin"] as const satisfies readonly UserRole[];
export type StaffRole = (typeof STAFF_ROLES)[number];

export const isStaffRole = (role: UserRole): role is StaffRole => (STAFF_ROLES as readonly UserRole[]).includes(role);
