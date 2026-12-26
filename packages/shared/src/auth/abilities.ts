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

// The only place that says what each role may do. The backend enforces it;
// the apps use it to hide what is not allowed.
export const defineAbilityFor = (user: AbilityUser): AppAbility => {
  const { can, cannot, build } = new AbilityBuilder<AppAbility>(createMongoAbility);

  switch (user.role) {
    case "admin":
      can("manage", "all");
      break;
    case "trainer":
      // Includes setting routes, logging one's own
      // ascents and removing anyone's route comments; a user only ever
      // edits or deletes their own logs.
      can("manage", "all");
      // Trainers see groups; only admins set them up.
      cannot(["create", "update", "delete"], "Group");
      // Trainers add and edit members; only admins delete them.
      cannot("delete", "Member");
      // Subscriptions and payments are for admins only.
      cannot("manage", "Subscription");
      // The activity log is for admins only.
      cannot("manage", "AuditEvent");
      // Enrollment requests hold parents' and children's contact data; admins only.
      cannot("manage", "EnrollmentRequest");
      // Who can log in, and with which role, is for admins only.
      cannot("manage", "Team");
      cannot("manage", "Climber");
      cannot("manage", "Org");
      // Trainers see the grade colors; only admins set them up.
      cannot(["create", "update", "delete"], "GradeBand");
      // Exported files take members' and guardians' data out of the app; admins only.
      cannot("export", "all");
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
