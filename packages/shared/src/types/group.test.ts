import { describe, expect, it } from "vitest";
import { canTrainInGroups, createGroupBody, groupResponse, listGroupMembersResponse } from "./group.js";

const validBody = { ownerId: "1", days: ["monday", "wednesday"], from: "17:00", to: "18:30" };

describe("createGroupBody", () => {
  it("accepts an owner, days and a time range, with no age range", () => {
    expect(createGroupBody.parse(validBody)).toEqual({ ...validBody, ageFrom: null, ageTo: null, maxMembers: null });
  });

  it("accepts a member limit", () => {
    expect(createGroupBody.parse({ ...validBody, maxMembers: 12 })).toMatchObject({ maxMembers: 12 });
  });

  it("accepts an age range open at either end", () => {
    expect(createGroupBody.parse({ ...validBody, ageFrom: 7, ageTo: 10 })).toMatchObject({ ageFrom: 7, ageTo: 10 });
    expect(createGroupBody.parse({ ...validBody, ageFrom: 7, ageTo: null })).toMatchObject({ ageFrom: 7, ageTo: null });
    expect(createGroupBody.parse({ ...validBody, ageTo: 10 })).toMatchObject({ ageFrom: null, ageTo: 10 });
  });

  it.each([
    ["no days", { days: [] }],
    ["an unknown day", { days: ["funday"] }],
    ["the same day twice", { days: ["monday", "monday"] }],
    ["a time without minutes", { from: "17" }],
    ["an hour past 23", { to: "24:00" }],
    ["an end before the start", { from: "18:30", to: "17:00" }],
    ["an end equal to the start", { from: "17:00", to: "17:00" }],
    ["a fractional age", { ageFrom: 7.5 }],
    ["a negative age", { ageFrom: -1 }],
    ["an age past 99", { ageTo: 100 }],
    ["an upper age below the lower age", { ageFrom: 10, ageTo: 7 }],
    ["a member limit of zero", { maxMembers: 0 }],
    ["a fractional member limit", { maxMembers: 1.5 }],
    ["a member limit past 999", { maxMembers: 1000 }],
  ])("rejects %s", (_label, override) => {
    expect(createGroupBody.safeParse({ ...validBody, ...override }).success).toBe(false);
  });
});

describe("groupResponse", () => {
  it("requires ISO datetimes for createdAt and updatedAt", () => {
    const value = {
      id: "1",
      owner: { id: "2", name: "Petra", surname: "Kovač" },
      days: ["monday"],
      from: "17:00",
      to: "18:30",
      ageFrom: 7,
      ageTo: null,
      maxMembers: 12,
      memberCount: 3,
      createdAt: "2026-11-15T17:00:22.251Z",
      updatedAt: "2026-11-15T17:00:22.251Z",
    };
    expect(groupResponse.parse(value)).toEqual(value);
    expect(groupResponse.safeParse({ ...value, updatedAt: "2026-11-15" }).success).toBe(false);
  });
});

describe("canTrainInGroups", () => {
  it("allows members without an account and climbers, not the team", () => {
    expect(canTrainInGroups({ user: null })).toBe(true);
    expect(canTrainInGroups({ user: { role: "climber" } })).toBe(true);
    expect(canTrainInGroups({ user: { role: "trainer" } })).toBe(false);
    expect(canTrainInGroups({ user: { role: "admin" } })).toBe(false);
  });
});

describe("listGroupMembersResponse", () => {
  it("accepts members with their contact details and guardians", () => {
    const value = {
      items: [
        {
          id: "4",
          name: "Ana",
          surname: "Horvat",
          birthday: "2014-03-12",
          email: null,
          phone: null,
          guardians: [{ id: "1", name: "Iva", surname: "Horvat", email: null, phone: "+385 91 123 4567" }],
          isNew: true,
        },
      ],
    };
    expect(listGroupMembersResponse.parse(value)).toEqual(value);
    expect(listGroupMembersResponse.safeParse({ items: [{ id: "4", name: "Ana" }] }).success).toBe(false);
  });
});
