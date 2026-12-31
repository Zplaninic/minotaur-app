import { z } from "zod";
import { MAX_PAGE_SIZE, type PaginationQuery } from "../types/common.js";
import {
  listArchivedMembersResponse,
  listMembersResponse,
  memberDiscountResponse,
  memberResponse,
  type CreateMemberBody,
  type ListMembersResponse,
  type MemberResponse,
  type SetMemberDiscountBody,
  type UpdateMemberBody,
} from "../types/member.js";
import type { ApiClient } from "./apiClient.js";
import { attendanceKeys } from "./attendance.js";
import { groupKeys } from "./groups.js";
import { guardianKeys } from "./guardians.js";

export const memberKeys = {
  all: ["members"] as const,
  lists: () => [...memberKeys.all, "list"] as const,
  list: (query: MembersPageQuery) => [...memberKeys.lists(), query] as const,
  pages: (pageSize: number, unpaid = false, search = "") =>
    [...memberKeys.all, "pages", pageSize, unpaid, search.trim()] as const,
  everyone: () => [...memberKeys.all, "everyone"] as const,
  archived: () => [...memberKeys.all, "archived"] as const,
  detail: (memberId: string) => [...memberKeys.all, "detail", memberId] as const,
  discount: (memberId: string) => [...memberKeys.all, "discount", memberId] as const,
};

// unpaid: only members with an unpaid past month. search: words to find in
// the name, surname or email.
export type MembersPageQuery = PaginationQuery & { unpaid?: boolean; search?: string };

export const fetchMembersPage = (api: ApiClient, query: MembersPageQuery): Promise<ListMembersResponse> => {
  const params = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize) });
  if (query.unpaid) {
    params.set("unpaid", "true");
  }
  const search = query.search?.trim();
  if (search) {
    params.set("search", search);
  }
  return api.fetch(`/members?${params.toString()}`, listMembersResponse);
};

// The page after `last`, or undefined when `last` was the final page.
export const nextMembersPage = (last: ListMembersResponse): number | undefined =>
  last.page * last.pageSize < last.total ? last.page + 1 : undefined;

export type MembersFilter = Pick<MembersPageQuery, "unpaid" | "search">;

// Every member the filter matches, fetched page by page. For pickers that
// need the whole club, and for exports.
export const fetchAllMembers = async (api: ApiClient, filter: MembersFilter = {}): Promise<MemberResponse[]> => {
  const members: MemberResponse[] = [];
  let page: number | undefined = 1;
  while (page !== undefined) {
    const result = await fetchMembersPage(api, { ...filter, page, pageSize: MAX_PAGE_SIZE });
    members.push(...result.items);
    page = nextMembersPage(result);
  }
  return members;
};

// Query options for TanStack Query: useQuery(memberQueries.list(api, query)).
export const memberQueries = {
  list: (api: ApiClient, query: MembersPageQuery) => ({
    queryKey: memberKeys.list(query),
    queryFn: () => fetchMembersPage(api, query),
  }),
  detail: (api: ApiClient, memberId: string) => ({
    queryKey: memberKeys.detail(memberId),
    queryFn: () => api.fetch(`/members/${encodeURIComponent(memberId)}`, memberResponse),
  }),
  discount: (api: ApiClient, memberId: string) => ({
    queryKey: memberKeys.discount(memberId),
    queryFn: () => api.fetch(`/members/${encodeURIComponent(memberId)}/discount`, memberDiscountResponse),
  }),
  archived: (api: ApiClient) => ({
    queryKey: memberKeys.archived(),
    queryFn: () => api.fetch("/members/archived", listArchivedMembersResponse),
  }),
  everyone: (api: ApiClient) => ({
    queryKey: memberKeys.everyone(),
    queryFn: () => fetchAllMembers(api),
  }),
};

export const createMember = (api: ApiClient, body: CreateMemberBody): Promise<MemberResponse> =>
  api.fetch("/members", memberResponse, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

// A new member can bring new guardians with it, so both lists go stale.
export const keysToInvalidateAfterCreateMember = [memberKeys.all, guardianKeys.all] as const;

export const updateMember = (api: ApiClient, memberId: string, body: UpdateMemberBody): Promise<MemberResponse> =>
  api.fetch(`/members/${encodeURIComponent(memberId)}`, memberResponse, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

// The member's name and details also show in groups and attendance, and the
// edit can add new guardians.
export const keysToInvalidateAfterUpdateMember = [
  memberKeys.all,
  guardianKeys.all,
  groupKeys.all,
  attendanceKeys.all,
] as const;

// The server answers 204 with no body.
export const setMemberNew = (api: ApiClient, memberId: string, isNew: boolean): Promise<undefined> =>
  api.fetch(`/members/${encodeURIComponent(memberId)}/new`, z.undefined(), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ isNew }),
  });

// The server answers 204 with no body.
export const setMemberDiscount = (
  api: ApiClient,
  memberId: string,
  body: SetMemberDiscountBody,
): Promise<undefined> =>
  api.fetch(`/members/${encodeURIComponent(memberId)}/discount`, z.undefined(), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

// The badge shows on the member, in member and group lists, and on attendance.
export const keysToInvalidateAfterSetMemberNew = [memberKeys.all, groupKeys.all, attendanceKeys.all] as const;

// The server answers 204 with no body.
export const archiveMember = (api: ApiClient, memberId: string): Promise<undefined> =>
  api.fetch(`/members/${encodeURIComponent(memberId)}`, z.undefined(), { method: "DELETE" });

// An archived member leaves every list, their groups, and the future month rosters.
export const keysToInvalidateAfterArchiveMember = [memberKeys.all, groupKeys.all, attendanceKeys.all] as const;

// Erases an archived member's personal data for good. The server answers 204 with no body.
export const eraseMember = (api: ApiClient, memberId: string): Promise<undefined> =>
  api.fetch(`/members/${encodeURIComponent(memberId)}/erase`, z.undefined(), { method: "POST" });
