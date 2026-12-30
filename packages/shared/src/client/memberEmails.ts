import { memberEmailsResponse, type MemberEmailsQuery } from "../types/memberEmails.js";
import type { ApiClient } from "./apiClient.js";
import { memberKeys } from "./members.js";

export const memberEmailsQueries = {
  list: (api: ApiClient, query: MemberEmailsQuery) => ({
    queryKey: [...memberKeys.all, "emails", query] as const,
    queryFn: () => {
      const params = new URLSearchParams({ payment: query.payment });
      if (query.payment !== "overdue") {
        params.set("month", query.month);
      }
      if (query.groupId !== undefined) {
        params.set("groupId", query.groupId);
      }
      return api.fetch(`/members/emails?${params.toString()}`, memberEmailsResponse);
    },
  }),
};
