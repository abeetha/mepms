import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createMaterialCategoryApi,
  getMaterialCategoryByIdApi,
  listMaterialCategoriesApi,
  updateMaterialCategoryApi,
  updateMaterialCategoryStatusApi,
} from '../api/materialCategoriesApi';
import type {
  CreateMaterialCategoryPayload,
  MaterialCategoryListParams,
  UpdateMaterialCategoryPayload,
  UpdateStatusPayload,
} from '../types';

export const materialCategoryQueryKeys = {
  all: ['material-categories'] as const,
  lists: () => [...materialCategoryQueryKeys.all, 'list'] as const,
  list: (params: MaterialCategoryListParams) =>
    [...materialCategoryQueryKeys.lists(), params] as const,
  details: () => [...materialCategoryQueryKeys.all, 'detail'] as const,
  detail: (id: number) => [...materialCategoryQueryKeys.details(), id] as const,
};

export function useMaterialCategoriesListQuery(
  params: MaterialCategoryListParams,
  enabled = true,
) {
  return useQuery({
    queryKey: materialCategoryQueryKeys.list(params),
    queryFn: () => listMaterialCategoriesApi(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useMaterialCategoryDetailQuery(id: number | null, enabled = true) {
  return useQuery({
    queryKey: materialCategoryQueryKeys.detail(id ?? 0),
    queryFn: () => getMaterialCategoryByIdApi(id as number),
    enabled: enabled && id !== null && id > 0,
  });
}

export function useCreateMaterialCategoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateMaterialCategoryPayload) => createMaterialCategoryApi(payload),
    onSuccess: async (created) => {
      queryClient.setQueryData(materialCategoryQueryKeys.detail(created.id), created);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: materialCategoryQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateMaterialCategoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateMaterialCategoryPayload }) =>
      updateMaterialCategoryApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(materialCategoryQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: materialCategoryQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateMaterialCategoryStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateStatusPayload }) =>
      updateMaterialCategoryStatusApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(materialCategoryQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: materialCategoryQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}
