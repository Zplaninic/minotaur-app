import type { DiscountBody } from "@repo/shared";
import {
  createDiscount,
  discountQueries,
  keysToInvalidateAfterDiscountChange,
  updateDiscount,
} from "@repo/shared/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";

export const useDiscounts = () => useQuery(discountQueries.list(api));

const useDiscountChange = (save: (body: DiscountBody) => Promise<unknown>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: save,
    onSuccess: async () => {
      await Promise.all(
        keysToInvalidateAfterDiscountChange.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

export const useCreateDiscount = () => useDiscountChange((body) => createDiscount(api, body));

export const useUpdateDiscount = (discountId: string) =>
  useDiscountChange((body) => updateDiscount(api, discountId, body));
