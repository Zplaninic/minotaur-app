import type { CreateMemberBody, GroupResponse, ImportMembersBody, ListMembersResponse, MemberEmailsQuery, MemberResponse, SetMemberDiscountBody, UpdateMemberBody } from "@repo/shared";
import {
  archiveMember,
  eraseMember,
  setMemberDiscount,
  setMemberNew,
  createMember,
  fetchAllMembers,
  groupQueries,
  importMembers,
  keysToInvalidateAfterArchiveMember,
  keysToInvalidateAfterSetMemberNew,
  keysToInvalidateAfterCreateMember,
  keysToInvalidateAfterImportMembers,
  keysToInvalidateAfterMonthPaymentChange,
  keysToInvalidateAfterUpdateMember,
  memberEmailsQueries,
  memberHistoryQueries,
  memberKeys,
  memberQueries,
  updateMember,
  type MembersFilter,
  type MembersPageQuery,
} from "@repo/shared/client";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";
import { findCached } from "./findCached";

export const useMembers = (query: MembersPageQuery) =>
  useQuery({ ...memberQueries.list(api, query), placeholderData: keepPreviousData });

type QueryToggle = { enabled?: boolean };

// Opened from the list, the member shows at once with what the list knows.
export const useMember = (memberId: string, options: QueryToggle = {}) => {
  const queryClient = useQueryClient();
  return useQuery({
    ...memberQueries.detail(api, memberId),
    placeholderData: () => findCached<ListMembersResponse, MemberResponse>(queryClient, memberKeys.lists(), memberId),
    ...options,
  });
};

// The member's groups and months: subscription, payment, attendance, comment.
export const useMemberHistory = (memberId: string, options: QueryToggle = {}) =>
  useQuery({ ...memberHistoryQueries.detail(api, memberId), ...options });

// Asked for anew each time and not kept: who has paid changes, and it is contact data.
// Not on focus, or the list would reload when coming back from the mail app.
// The previous list stays while the next one loads, so the popup keeps its size.
export const useMemberEmails = (query: MemberEmailsQuery) =>
  useQuery({
    ...memberEmailsQueries.list(api, query),
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

// For those who may delete members and see payments.
export const useArchivedMembers = () => useQuery(memberQueries.archived(api));

// The name also shows in groups, sheets, payments, enrollments and the log, so everything is asked for anew.
export const useEraseMember = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => eraseMember(api, memberId),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
    },
  });
};

// For those who may see payments.
export const useMemberDiscount = (memberId: string) => useQuery(memberQueries.discount(api, memberId));

export const useSetMemberDiscount = (memberId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SetMemberDiscountBody) => setMemberDiscount(api, memberId, body),
    onSuccess: async () => {
      await Promise.all(
        keysToInvalidateAfterMonthPaymentChange.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

// Every member of the club, for pickers.
export const useAllMembers = () => useQuery(memberQueries.everyone(api));

export const useCreateMember = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateMemberBody) => createMember(api, body),
    onSuccess: async () => {
      await Promise.all(
        keysToInvalidateAfterCreateMember.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

export const useUpdateMember = (memberId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateMemberBody) => updateMember(api, memberId, body),
    onSuccess: async () => {
      await Promise.all(
        keysToInvalidateAfterUpdateMember.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

export const useArchiveMember = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => archiveMember(api, memberId),
    onSuccess: async () => {
      await Promise.all(
        keysToInvalidateAfterArchiveMember.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

export const useSetMemberNew = (memberId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (isNew: boolean) => setMemberNew(api, memberId, isNew),
    onSuccess: async () => {
      await Promise.all(
        keysToInvalidateAfterSetMemberNew.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

// A dry run only checks the rows, so nothing goes stale.
export const useImportMembers = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ImportMembersBody) => importMembers(api, body),
    onSuccess: async (result) => {
      if (!result.imported) {
        return;
      }
      await Promise.all(
        keysToInvalidateAfterImportMembers.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

export type MembersExport = {
  members: MemberResponse[];
  // The groups each member is in, by member id.
  groupsByMember: Map<string, GroupResponse[]>;
};

// Everything a members export holds, fetched fresh when asked for: every
// member the filter matches, and the roster of every group.
export const useExportMembers = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (filter: MembersFilter): Promise<MembersExport> => {
      const [members, groups] = await Promise.all([
        fetchAllMembers(api, filter),
        queryClient.fetchQuery(groupQueries.list(api)),
      ]);
      const rosters = await Promise.all(
        groups.items.map((group) => queryClient.fetchQuery(groupQueries.members(api, group.id))),
      );
      const groupsByMember = new Map<string, GroupResponse[]>();
      groups.items.forEach((group, index) => {
        for (const member of rosters[index]?.items ?? []) {
          groupsByMember.set(member.id, [...(groupsByMember.get(member.id) ?? []), group]);
        }
      });
      return { members, groupsByMember };
    },
  });
};
