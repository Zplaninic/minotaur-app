import { discountResponse, listDiscountsResponse, type DiscountBody, type DiscountResponse } from "../types/discount.js";
import type { ApiClient } from "./apiClient.js";
import { attendanceKeys } from "./attendance.js";
import { memberKeys } from "./members.js";
import { subscriptionKeys } from "./subscriptions.js";

export const discountKeys = {
  all: ["discounts"] as const,
  list: () => [...discountKeys.all, "list"] as const,
};

// Query options for TanStack Query: useQuery(discountQueries.list(api)).
export const discountQueries = {
  list: (api: ApiClient) => ({
    queryKey: discountKeys.list(),
    queryFn: () => api.fetch("/discounts", listDiscountsResponse),
  }),
};

const jsonRequest = (method: "POST" | "PUT", body: DiscountBody): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const createDiscount = (api: ApiClient, body: DiscountBody): Promise<DiscountResponse> =>
  api.fetch("/discounts", discountResponse, jsonRequest("POST", body));

export const updateDiscount = (api: ApiClient, discountId: string, body: DiscountBody): Promise<DiscountResponse> =>
  api.fetch(`/discounts/${encodeURIComponent(discountId)}`, discountResponse, jsonRequest("PUT", body));

// An edit changes what its members pay: the sheets, the summary, the overdue
// list and the members' own discount.
export const keysToInvalidateAfterDiscountChange = [
  discountKeys.all,
  attendanceKeys.all,
  subscriptionKeys.all,
  memberKeys.all,
] as const;
