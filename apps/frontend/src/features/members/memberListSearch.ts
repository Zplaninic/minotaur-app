import { DEFAULT_PAGE_SIZE, MAX_MEMBER_SEARCH_LENGTH } from "@repo/shared";
import type { MembersPageQuery } from "@repo/shared/client";
import { z } from "zod";

// The members list's search, filter and page, kept in the address so they
// survive a reload and going back. What is off is left out of the address; an
// unreadable value counts as off.
export const memberListSearch = z.object({
  // Coerced: the router reads a hand-typed ?search=123 as a number.
  search: z.coerce.string().trim().min(1).max(MAX_MEMBER_SEARCH_LENGTH).optional().catch(undefined),
  unpaid: z.literal(true).optional().catch(undefined),
  page: z.int().min(1).optional().catch(undefined),
});
export type MemberListSearch = z.infer<typeof memberListSearch>;

// The list request behind the address. Only those who may see payments can
// filter by them.
export const memberListQuery = (search: MemberListSearch, canFilterUnpaid: boolean) =>
  ({
    page: search.page ?? 1,
    pageSize: DEFAULT_PAGE_SIZE,
    unpaid: canFilterUnpaid && search.unpaid === true,
    search: search.search ?? "",
  }) satisfies MembersPageQuery;
