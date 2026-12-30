import { expect, it } from "vitest";
import type { ApiClient } from "./apiClient.js";
import { memberEmailsQueries } from "./memberEmails.js";

it("sends only the filters that are set", async () => {
  const paths: string[] = [];
  const api: ApiClient = {
    fetch: async (path, schema) => {
      paths.push(path);
      return schema.parse({ memberCount: 0, emails: [], membersWithoutEmail: [] });
    },
  };
  await memberEmailsQueries.list(api, { payment: "all", month: "2026-12" }).queryFn();
  await memberEmailsQueries.list(api, { payment: "unpaid", month: "2026-12", groupId: "3" }).queryFn();
  await memberEmailsQueries.list(api, { payment: "overdue" }).queryFn();
  expect(paths).toEqual([
    "/members/emails?payment=all&month=2026-12",
    "/members/emails?payment=unpaid&month=2026-12&groupId=3",
    "/members/emails?payment=overdue",
  ]);
});
