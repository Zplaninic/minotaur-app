import { AbilityBuilder, createMongoAbility, type MongoAbility } from "@casl/ability";
import type { UserRole } from "../types/user.js";

export type Action = "manage" | "read" | "create" | "update" | "delete" | "export";
export type Subject =
  | "Guardian"
  | "Member"
  | "Group"
  | "Attendance"
  | "Subscription"
  | "AuditEvent"
  | "EnrollmentRequest"
  | "Team"
  | "GradeBand"
  | "Route"
  | "RouteLog"
  | "RouteComment"
  // Removing other users' route comments. Without it a user removes only their own.
  | "OthersRouteComments"
  // Climber accounts: linking them to members, passwords, archiving.
  | "Climber"
  // The org's settings, such as its signup link.
  | "Org"
  | "all";
export type AppAbility = MongoAbility<[Action, Subject]>;

export type AbilityUser = { userId: string; role: UserRole };

const CRUD: Action[] = ["read", "create", "update", "delete"];

// The only place that says what each role may do. The backend enforces it;
// the apps use it to hide what is not allowed.
export const defineAbilityFor = (user: AbilityUser): AppAbility => {
  const { can, build } = new AbilityBuilder<AppAbility>(createMongoAbility);

  switch (user.role) {
    case "admin":
      can("manage", "all");
      break;
    case "trainer":
      // Only what is listed here: a new subject stays closed to trainers until
      // it is added. Subscriptions, payments, the activity log, enrollments,
      // accounts and exports are for admins.
      can(["read", "create", "update"], "Member");
      can(CRUD, "Guardian");
      can("read", "Group");
      // Includes a month's subscription and Paid, which are saved on the sheet.
      can(CRUD, "Attendance");
      can("read", "GradeBand");
      // A user only ever edits or deletes their own logs.
      can(CRUD, ["Route", "RouteLog", "RouteComment", "OthersRouteComments"]);
      break;
    case "climber":
      // Browse the routes, see who climbed them, keep a log of one's own
      // climbs, and comment. The service lets users change only their own logs.
      can("read", ["Route", "GradeBand", "RouteLog", "RouteComment"]);
      can(["create", "update", "delete"], "RouteLog");
      can(["create", "delete"], "RouteComment");
      break;
  }

  return build();
};

// For logged-out users: allows nothing.
export const emptyAbility = (): AppAbility => createMongoAbility<AppAbility>([]);
