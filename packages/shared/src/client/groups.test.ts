import { describe, expect, it } from "vitest";
import type { MemberResponse } from "../types/member.js";
import type { UserRole } from "../types/user.js";
import type { ApiClient } from "./apiClient.js";
import {
  archiveGroup,
  groupAgeRangeKind,
  groupKeys,
  groupMemberCandidates,
  isGroupOverLimit,
  updateGroup,
} from "./groups.js";

const member = (id: string, role: UserRole | null = null): MemberResponse => ({
  id,
  orgId: "1",
  name: "Ana",
  surname: "Horvat",
  birthday: "2014-03-12",
  taxNumber: null,
  email: null,
  phone: null,
  guardians: [],
  user: role === null ? null : { id: `u${id}`, role },
  isNew: false,
  createdAt: "2026-11-15T17:00:22.251Z",
});

describe("groupKeys", () => {
  it("nests every group query under the same root, so one invalidation covers all", () => {
    expect(groupKeys.list().slice(0, 1)).toEqual(groupKeys.all);
    expect(groupKeys.detail("7").slice(0, 1)).toEqual(groupKeys.all);
    expect(groupKeys.members("7").slice(0, 1)).toEqual(groupKeys.all);
  });
});

describe("groupMemberCandidates", () => {
  it("keeps members off the team who are not in the group yet", () => {
    const members = [member("1"), member("2"), member("3", "trainer"), member("4", "admin"), member("5", "climber")];
    const current = [member("2")];
    expect(groupMemberCandidates(members, current).map((candidate) => candidate.id)).toEqual(["1", "5"]);
  });
});

describe("archiveGroup", () => {
  it("sends DELETE to the group and accepts an empty answer", async () => {
    const calls: { path: string; method: string | undefined }[] = [];
    const api: ApiClient = {
      fetch: async (path, schema, init) => {
        calls.push({ path, method: init?.method });
        return schema.parse(undefined);
      },
    };
    expect(await archiveGroup(api, "3")).toBeUndefined();
    expect(calls).toEqual([{ path: "/groups/3", method: "DELETE" }]);
  });
});

describe("updateGroup", () => {
  it("sends PUT with the whole group", async () => {
    const calls: { path: string; method: string | undefined; body: unknown }[] = [];
    const response = {
      id: "3",
      owner: { id: "2", name: "Petra", surname: "Kovač" },
      days: ["monday"],
      from: "17:00",
      to: "18:30",
      ageFrom: 7,
      ageTo: 10,
      maxMembers: 12,
      memberCount: 0,
      createdAt: "2026-11-15T17:00:22.251Z",
      updatedAt: "2026-11-15T17:00:22.251Z",
    };
    const api: ApiClient = {
      fetch: async (path, schema, init) => {
        calls.push({ path, method: init?.method, body: JSON.parse(String(init?.body)) });
        return schema.parse(response);
      },
    };
    const body = {
      ownerId: "2",
      days: ["monday" as const],
      from: "17:00",
      to: "18:30",
      ageFrom: 7,
      ageTo: 10,
      maxMembers: 12,
    };
    expect(await updateGroup(api, "3", body)).toEqual(response);
    expect(calls).toEqual([{ path: "/groups/3", method: "PUT", body }]);
  });
});

describe("groupAgeRangeKind", () => {
  it.each([
    [7, 10, "range"],
    [7, null, "from"],
    [null, 10, "to"],
    [null, null, null],
  ] as const)("names %s to %s as %s", (ageFrom, ageTo, kind) => {
    expect(groupAgeRangeKind({ ageFrom, ageTo })).toBe(kind);
  });
});

describe("isGroupOverLimit", () => {
  it.each([
    [null, 30, false],
    [12, 11, false],
    [12, 12, false],
    [12, 13, true],
  ] as const)("with a limit of %s and %s members is %s", (maxMembers, memberCount, over) => {
    expect(isGroupOverLimit({ maxMembers, memberCount })).toBe(over);
  });
});
