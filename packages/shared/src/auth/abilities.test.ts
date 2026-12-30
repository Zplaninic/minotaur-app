import { describe, expect, it } from "vitest";
import { userRole } from "../types/user.js";
import { defineAbilityFor, emptyAbility, type Action, type Subject } from "./abilities.js";
import { isStaffRole, STAFF_ROLES } from "./roles.js";

describe("defineAbilityFor", () => {
  it.each(["admin", "trainer"] as const)("lets %s manage members and guardians", (role) => {
    const ability = defineAbilityFor({ userId: "1", role });
    expect(ability.can("create", "Member")).toBe(true);
    expect(ability.can("read", "Guardian")).toBe(true);
  });

  it("lets only an admin delete members", () => {
    expect(defineAbilityFor({ userId: "1", role: "admin" }).can("delete", "Member")).toBe(true);
    const trainer = defineAbilityFor({ userId: "1", role: "trainer" });
    expect(trainer.can("delete", "Member")).toBe(false);
    expect(trainer.can("update", "Member")).toBe(true);
  });

  it("lets a trainer tick a member's month as paid", () => {
    // Paid and the month's subscription are saved through Attendance.
    expect(defineAbilityFor({ userId: "1", role: "trainer" }).can("update", "Attendance")).toBe(true);
  });

  // Fails when a trainer gains or loses anything, a new subject included.
  it("gives a trainer exactly these permissions", () => {
    const crud = ["read", "create", "update", "delete"];
    const expected: Record<Exclude<Subject, "all">, string[]> = {
      Guardian: crud,
      Member: ["read", "create", "update"],
      Group: ["read"],
      Attendance: crud,
      Subscription: [],
      AuditEvent: [],
      EnrollmentRequest: [],
      Team: [],
      GradeBand: ["read"],
      Route: crud,
      RouteLog: crud,
      RouteComment: crud,
      OthersRouteComments: crud,
      Climber: [],
      Org: [],
    };
    const trainer = defineAbilityFor({ userId: "1", role: "trainer" });
    const allowed = Object.fromEntries(
      Object.keys(expected).map((subject) => [
        subject,
        [...crud, "export"].filter((action) => trainer.can(action as Action, subject as Subject)),
      ]),
    );
    expect(allowed).toEqual(expected);
  });

  it("lets an admin create groups", () => {
    expect(defineAbilityFor({ userId: "1", role: "admin" }).can("create", "Group")).toBe(true);
  });

  it("lets a trainer read groups but not change them", () => {
    const ability = defineAbilityFor({ userId: "1", role: "trainer" });
    expect(ability.can("read", "Group")).toBe(true);
    expect(ability.can("create", "Group")).toBe(false);
    expect(ability.can("update", "Group")).toBe(false);
    expect(ability.can("delete", "Group")).toBe(false);
  });

  it("lets an admin manage subscriptions", () => {
    const ability = defineAbilityFor({ userId: "1", role: "admin" });
    expect(ability.can("create", "Subscription")).toBe(true);
    expect(ability.can("update", "Subscription")).toBe(true);
  });

  it("gives a trainer no access to subscriptions", () => {
    const ability = defineAbilityFor({ userId: "1", role: "trainer" });
    expect(ability.can("read", "Subscription")).toBe(false);
    expect(ability.can("create", "Subscription")).toBe(false);
    expect(ability.can("update", "Subscription")).toBe(false);
    expect(ability.can("delete", "Subscription")).toBe(false);
  });

  it("lets an admin read the activity log", () => {
    expect(defineAbilityFor({ userId: "1", role: "admin" }).can("read", "AuditEvent")).toBe(true);
  });

  it("gives a trainer no access to the activity log", () => {
    expect(defineAbilityFor({ userId: "1", role: "trainer" }).can("read", "AuditEvent")).toBe(false);
  });

  it("lets an admin manage enrollment requests", () => {
    const ability = defineAbilityFor({ userId: "1", role: "admin" });
    expect(ability.can("read", "EnrollmentRequest")).toBe(true);
    expect(ability.can("update", "EnrollmentRequest")).toBe(true);
  });

  it("gives a trainer no access to enrollment requests", () => {
    const ability = defineAbilityFor({ userId: "1", role: "trainer" });
    for (const action of ["read", "create", "update", "delete"] as const) {
      expect(ability.can(action, "EnrollmentRequest")).toBe(false);
    }
  });

  it("lets an admin export members and attendance", () => {
    const ability = defineAbilityFor({ userId: "1", role: "admin" });
    expect(ability.can("export", "Member")).toBe(true);
    expect(ability.can("export", "Attendance")).toBe(true);
  });

  it("lets a trainer export nothing", () => {
    const ability = defineAbilityFor({ userId: "1", role: "trainer" });
    expect(ability.can("export", "Member")).toBe(false);
    expect(ability.can("export", "Attendance")).toBe(false);
    expect(ability.can("read", "Member")).toBe(true);
  });

  it("lets an admin manage the team", () => {
    const ability = defineAbilityFor({ userId: "1", role: "admin" });
    expect(ability.can("read", "Team")).toBe(true);
    expect(ability.can("create", "Team")).toBe(true);
  });

  it.each(["Team", "Climber", "Org"] as const)("gives a trainer no access to %s", (subject) => {
    const ability = defineAbilityFor({ userId: "1", role: "trainer" });
    for (const action of ["read", "create", "update", "delete"] as const) {
      expect(ability.can(action, subject)).toBe(false);
    }
  });

  it.each(["Climber", "Org"] as const)("lets an admin manage %s", (subject) => {
    expect(defineAbilityFor({ userId: "1", role: "admin" }).can("update", subject)).toBe(true);
  });

  it.each(["admin", "trainer"] as const)("lets %s keep attendance in every group", (role) => {
    const ability = defineAbilityFor({ userId: "1", role });
    for (const action of ["read", "create", "update", "delete"] as const) {
      expect(ability.can(action, "Attendance")).toBe(true);
    }
  });

  it.each(["admin", "trainer"] as const)("lets %s set routes and log ascents", (role) => {
    const ability = defineAbilityFor({ userId: "1", role });
    for (const subject of ["Route", "RouteLog"] as const) {
      for (const action of ["read", "create", "update", "delete"] as const) {
        expect(ability.can(action, subject)).toBe(true);
      }
    }
  });

  it("lets only admins set up grade colors; trainers see them", () => {
    const admin = defineAbilityFor({ userId: "1", role: "admin" });
    const trainer = defineAbilityFor({ userId: "1", role: "trainer" });
    expect(trainer.can("read", "GradeBand")).toBe(true);
    for (const action of ["create", "update", "delete"] as const) {
      expect(admin.can(action, "GradeBand")).toBe(true);
      expect(trainer.can(action, "GradeBand")).toBe(false);
    }
  });

  it.each(["admin", "trainer"] as const)("lets %s comment and remove anyone's route comments", (role) => {
    const ability = defineAbilityFor({ userId: "1", role });
    for (const action of ["read", "create", "delete"] as const) {
      expect(ability.can(action, "RouteComment")).toBe(true);
    }
    expect(ability.can("delete", "OthersRouteComments")).toBe(true);
  });

  it("lets a climber browse routes and log their own climbs", () => {
    const ability = defineAbilityFor({ userId: "1", role: "climber" });
    expect(ability.can("read", "Route")).toBe(true);
    expect(ability.can("read", "GradeBand")).toBe(true);
    for (const action of ["read", "create", "update", "delete"] as const) {
      expect(ability.can(action, "RouteLog")).toBe(true);
    }
  });

  it("lets a climber comment and remove only their own comments", () => {
    const ability = defineAbilityFor({ userId: "1", role: "climber" });
    for (const action of ["read", "create", "delete"] as const) {
      expect(ability.can(action, "RouteComment")).toBe(true);
    }
    expect(ability.can("delete", "OthersRouteComments")).toBe(false);
  });

  it("lets a climber change no routes and see no club data", () => {
    const ability = defineAbilityFor({ userId: "1", role: "climber" });
    expect(ability.can("create", "Route")).toBe(false);
    expect(ability.can("update", "Route")).toBe(false);
    expect(ability.can("create", "GradeBand")).toBe(false);
    for (const subject of ["Member", "Guardian", "Group", "Attendance", "Subscription", "Team", "Climber", "Org"] as const) {
      expect(ability.can("read", subject)).toBe(false);
    }
  });

  it("allows nothing when logged out", () => {
    expect(emptyAbility().can("read", "Member")).toBe(false);
  });
});

describe("staff roles", () => {
  it("are trainer and admin only", () => {
    expect(userRole.options.filter(isStaffRole)).toEqual([...STAFF_ROLES]);
  });
});
