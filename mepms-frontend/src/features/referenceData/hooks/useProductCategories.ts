import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createProductCategoryApi,
  getProductCategoryByIdApi,
  listProductCategoriesApi,
  updateProductCategoryApi,
  updateProductCategoryStatusApi,
} from '../api/productCategoriesApi';
import type {
  CreateProductCategoryPayload,
  ProductCategoryListParams,
  UpdateProductCategoryPayload,
  UpdateStatusPayload,
} from '../types';

export const productCategoryQueryKeys = {
  all: ['product-categories'] as const,
  lists: () => [...productCategoryQueryKeys.all, 'list'] as const,
  list: (params: ProductCategoryListParams) =>
    [...productCategoryQueryKeys.lists(), params] as const,
  details: () => [...productCategoryQueryKeys.all, 'detail'] as const,
  detail: (id: number) => [...productCategoryQueryKeys.details(), id] as const,
};

export function useProductCategoriesListQuery(
  params: ProductCategoryListParams,
  enabled = true,
) {
  return useQuery({
    queryKey: productCategoryQueryKeys.list(params),
    queryFn: () => listProductCategoriesApi(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useProductCategoryDetailQuery(id: number | null, enabled = true) {
  return useQuery({
    queryKey: productCategoryQueryKeys.detail(id ?? 0),
    queryFn: () => getProductCategoryByIdApi(id as number),
    enabled: enabled && id !== null && id > 0,
  });
}

export function useCreateProductCategoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateProductCategoryPayload) => createProductCategoryApi(payload),
    onSuccess: async (created) => {
      queryClient.setQueryData(productCategoryQueryKeys.detail(created.id), created);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productCategoryQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateProductCategoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateProductCategoryPayload }) =>
      updateProductCategoryApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(productCategoryQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productCategoryQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateProductCategoryStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateStatusPayload }) =>
      updateProductCategoryStatusApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(productCategoryQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: productCategoryQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}
