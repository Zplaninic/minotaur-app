import { describe, expect, it } from "vitest";
import { memberRole } from "../types/member.js";
import { defineAbilityFor, emptyAbility } from "./abilities.js";
import { isLoginRole, LOGIN_ROLES } from "./roles.js";

describe("defineAbilityFor", () => {
  it.each(["admin", "trainer"] as const)("lets %s manage members and guardians", (role) => {
    const ability = defineAbilityFor({ memberId: "1", role });
    expect(ability.can("create", "Member")).toBe(true);
    expect(ability.can("read", "Guardian")).toBe(true);
  });

  it("lets an admin create groups", () => {
    expect(defineAbilityFor({ memberId: "1", role: "admin" }).can("create", "Group")).toBe(true);
  });

  it("lets a trainer read groups but not change them", () => {
    const ability = defineAbilityFor({ memberId: "1", role: "trainer" });
    expect(ability.can("read", "Group")).toBe(true);
    expect(ability.can("create", "Group")).toBe(false);
    expect(ability.can("update", "Group")).toBe(false);
    expect(ability.can("delete", "Group")).toBe(false);
  });

  it("lets an admin manage subscriptions", () => {
    const ability = defineAbilityFor({ memberId: "1", role: "admin" });
    expect(ability.can("create", "Subscription")).toBe(true);
    expect(ability.can("update", "Subscription")).toBe(true);
  });

  it("gives a trainer no access to subscriptions", () => {
    const ability = defineAbilityFor({ memberId: "1", role: "trainer" });
    expect(ability.can("read", "Subscription")).toBe(false);
    expect(ability.can("create", "Subscription")).toBe(false);
    expect(ability.can("update", "Subscription")).toBe(false);
    expect(ability.can("delete", "Subscription")).toBe(false);
  });

  it("lets an admin read the activity log", () => {
    expect(defineAbilityFor({ memberId: "1", role: "admin" }).can("read", "AuditEvent")).toBe(true);
  });

  it("gives a trainer no access to the activity log", () => {
    expect(defineAbilityFor({ memberId: "1", role: "trainer" }).can("read", "AuditEvent")).toBe(false);
  });

  it("lets an admin manage enrollment requests", () => {
    const ability = defineAbilityFor({ memberId: "1", role: "admin" });
    expect(ability.can("read", "EnrollmentRequest")).toBe(true);
    expect(ability.can("update", "EnrollmentRequest")).toBe(true);
  });

  it("gives a trainer no access to enrollment requests", () => {
    const ability = defineAbilityFor({ memberId: "1", role: "trainer" });
    for (const action of ["read", "create", "update", "delete"] as const) {
      expect(ability.can(action, "EnrollmentRequest")).toBe(false);
    }
  });

  it("lets an admin export members and attendance", () => {
    const ability = defineAbilityFor({ memberId: "1", role: "admin" });
    expect(ability.can("export", "Member")).toBe(true);
    expect(ability.can("export", "Attendance")).toBe(true);
  });

  it("lets a trainer export nothing", () => {
    const ability = defineAbilityFor({ memberId: "1", role: "trainer" });
    expect(ability.can("export", "Member")).toBe(false);
    expect(ability.can("export", "Attendance")).toBe(false);
    expect(ability.can("read", "Member")).toBe(true);
  });

  it("lets an admin manage the team", () => {
    const ability = defineAbilityFor({ memberId: "1", role: "admin" });
    expect(ability.can("read", "Team")).toBe(true);
    expect(ability.can("create", "Team")).toBe(true);
  });

  it("gives a trainer no access to the team", () => {
    const ability = defineAbilityFor({ memberId: "1", role: "trainer" });
    for (const action of ["read", "create", "update", "delete"] as const) {
      expect(ability.can(action, "Team")).toBe(false);
    }
  });

  it.each(["admin", "trainer"] as const)("lets %s keep attendance in every group", (role) => {
    const ability = defineAbilityFor({ memberId: "1", role });
    for (const action of ["read", "create", "update", "delete"] as const) {
      expect(ability.can(action, "Attendance")).toBe(true);
    }
  });

  it.each(["admin", "trainer"] as const)("lets %s set routes and log ascents", (role) => {
    const ability = defineAbilityFor({ memberId: "1", role });
    for (const subject of ["Sector", "HoldColor", "Route", "RouteLog"] as const) {
      for (const action of ["read", "create", "update", "delete"] as const) {
        expect(ability.can(action, subject)).toBe(true);
      }
    }
  });

  it.each(["member", "child"] as const)("lets %s do nothing", (role) => {
    const ability = defineAbilityFor({ memberId: "1", role });
    expect(ability.can("read", "Member")).toBe(false);
    expect(ability.can("create", "Member")).toBe(false);
  });

  it("allows nothing when logged out", () => {
    expect(emptyAbility().can("read", "Member")).toBe(false);
  });
});

describe("login roles", () => {
  it("are trainer and admin only", () => {
    expect(memberRole.options.filter(isLoginRole)).toEqual([...LOGIN_ROLES]);
  });
});
