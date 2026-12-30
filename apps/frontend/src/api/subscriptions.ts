import type { Month, SetMonthWaivedBody, SubscriptionBody } from "@repo/shared";
import {
  createSubscription,
  keysToInvalidateAfterMonthPaymentChange,
  keysToInvalidateAfterSubscriptionChange,
  setMemberMonthPaid,
  setMemberMonthWaived,
  subscriptionQueries,
  updateSubscription,
} from "@repo/shared/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";

export const useSubscriptions = () => useQuery(subscriptionQueries.list(api));

type QueryToggle = { enabled?: boolean };

export const useSubscriptionSummary = (month: Month, options: QueryToggle = {}) =>
  useQuery({ ...subscriptionQueries.summary(api, month), ...options });

export const useOverduePayments = (options: QueryToggle = {}) =>
  useQuery({ ...subscriptionQueries.overdue(api), ...options });

// Marks an unpaid past month paid, whether or not the member or group is archived.
export const useMarkMonthPaid = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ memberId, month }: { memberId: string; month: Month }) =>
      setMemberMonthPaid(api, memberId, month, true),
    onSuccess: async () => {
      await Promise.all(
        keysToInvalidateAfterMonthPaymentChange.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

// Waives a member's month, or makes it owed again.
export const useSetMonthWaived = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ memberId, month, ...body }: { memberId: string; month: Month } & SetMonthWaivedBody) =>
      setMemberMonthWaived(api, memberId, month, body),
    onSuccess: async () => {
      await Promise.all(
        keysToInvalidateAfterMonthPaymentChange.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

const useSubscriptionChange = (save: (body: SubscriptionBody) => Promise<unknown>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await Promise.all(
        keysToInvalidateAfterSubscriptionChange.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

export const useCreateSubscription = () => useSubscriptionChange((body) => createSubscription(api, body));

export const useUpdateSubscription = (subscriptionId: string) =>
  useSubscriptionChange((body) => updateSubscription(api, subscriptionId, body));
