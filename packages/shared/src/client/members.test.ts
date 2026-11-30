import { describe, expect, it } from "vitest";
import type { ApiClient } from "./apiClient.js";
import { formatCalendarDate, formatPersonName } from "./format.js";
import { archiveMember, fetchAllMembers, fetchMembersPage, memberKeys, nextMembersPage } from "./members.js";

describe("nextMembersPage", () => {
  it("returns the next page while members remain", () => {
    expect(nextMembersPage({ items: [], page: 1, pageSize: 20, total: 21 })).toBe(2);
  });

  it("returns undefined after the last page", () => {
    expect(nextMembersPage({ items: [], page: 2, pageSize: 20, total: 40 })).toBeUndefined();
  });
});

describe("memberKeys", () => {
  it("nests every member query under the same root, so one invalidation covers all", () => {
    expect(memberKeys.list({ page: 1, pageSize: 20 }).slice(0, 1)).toEqual(memberKeys.all);
    expect(memberKeys.pages(20).slice(0, 1)).toEqual(memberKeys.all);
    expect(memberKeys.everyone().slice(0, 1)).toEqual(memberKeys.all);
  });
});

describe("fetchAllMembers", () => {
  it("asks for page after page until the last one", async () => {
    const paths: string[] = [];
    const api: ApiClient = {
      fetch: async (path, schema) => {
        paths.push(path);
        return schema.parse({ items: [], page: paths.length, pageSize: 100, total: 150 });
      },
    };
    expect(await fetchAllMembers(api)).toEqual([]);
    expect(paths).toEqual(["/members?page=1&pageSize=100", "/members?page=2&pageSize=100"]);
  });

  it("keeps the filter on every page", async () => {
    const paths: string[] = [];
    const api: ApiClient = {
      fetch: async (path, schema) => {
        paths.push(path);
        return schema.parse({ items: [], page: paths.length, pageSize: 100, total: 150 });
      },
    };
    await fetchAllMembers(api, { unpaid: true, search: " ana " });
    expect(paths).toEqual([
      "/members?page=1&pageSize=100&unpaid=true&search=ana",
      "/members?page=2&pageSize=100&unpaid=true&search=ana",
    ]);
  });
});

describe("fetchMembersPage", () => {
  it("asks only for members with unpaid past months when filtered", async () => {
    const paths: string[] = [];
    const api: ApiClient = {
      fetch: async (path, schema) => {
        paths.push(path);
        return schema.parse({ items: [], page: 1, pageSize: 20, total: 0 });
      },
    };
    await fetchMembersPage(api, { page: 1, pageSize: 20 });
    await fetchMembersPage(api, { page: 2, pageSize: 20, unpaid: true });
    expect(paths).toEqual(["/members?page=1&pageSize=20", "/members?page=2&pageSize=20&unpaid=true"]);
  });

  it("sends a trimmed search and leaves out a blank one", async () => {
    const paths: string[] = [];
    const api: ApiClient = {
      fetch: async (path, schema) => {
        paths.push(path);
        return schema.parse({ items: [], page: 1, pageSize: 20, total: 0 });
      },
    };
    await fetchMembersPage(api, { page: 1, pageSize: 20, search: "  ana horvat " });
    await fetchMembersPage(api, { page: 1, pageSize: 20, search: "   " });
    expect(paths).toEqual(["/members?page=1&pageSize=20&search=ana+horvat", "/members?page=1&pageSize=20"]);
  });

  it("keeps filtered and unfiltered pages apart in the cache", () => {
    expect(memberKeys.pages(20, true)).not.toEqual(memberKeys.pages(20));
    expect(memberKeys.pages(20, false, "ana")).not.toEqual(memberKeys.pages(20));
  });
});

describe("archiveMember", () => {
  it("sends DELETE to the member and accepts an empty answer", async () => {
    const calls: { path: string; method: string | undefined }[] = [];
    const api: ApiClient = {
      fetch: async (path, schema, init) => {
        calls.push({ path, method: init?.method });
        return schema.parse(undefined);
      },
    };
    expect(await archiveMember(api, "7")).toBeUndefined();
    expect(calls).toEqual([{ path: "/members/7", method: "DELETE" }]);
  });
});

describe("format", () => {
  it("formats a calendar date without shifting the day", () => {
    expect(formatCalendarDate("2014-03-12", "en")).toBe("Mar 12, 2014");
  });

  it("puts the name before the surname", () => {
    expect(formatPersonName({ name: "Ana", surname: "Horvat" })).toBe("Ana Horvat");
  });
});
