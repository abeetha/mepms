import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createSizeApi,
  getSizeByIdApi,
  listSizesApi,
  updateSizeApi,
  updateSizeStatusApi,
} from '../api/sizesApi';
import type {
  CreateSizePayload,
  SizeListParams,
  UpdateSizePayload,
  UpdateStatusPayload,
} from '../types';

export const sizeQueryKeys = {
  all: ['sizes'] as const,
  lists: () => [...sizeQueryKeys.all, 'list'] as const,
  list: (params: SizeListParams) => [...sizeQueryKeys.lists(), params] as const,
  details: () => [...sizeQueryKeys.all, 'detail'] as const,
  detail: (id: number) => [...sizeQueryKeys.details(), id] as const,
};

export function useSizesListQuery(params: SizeListParams, enabled = true) {
  return useQuery({
    queryKey: sizeQueryKeys.list(params),
    queryFn: () => listSizesApi(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useSizeDetailQuery(id: number | null, enabled = true) {
  return useQuery({
    queryKey: sizeQueryKeys.detail(id ?? 0),
    queryFn: () => getSizeByIdApi(id as number),
    enabled: enabled && id !== null && id > 0,
  });
}

export function useCreateSizeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateSizePayload) => createSizeApi(payload),
    onSuccess: async (created) => {
      queryClient.setQueryData(sizeQueryKeys.detail(created.id), created);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: sizeQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateSizeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateSizePayload }) =>
      updateSizeApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(sizeQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: sizeQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateSizeStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateStatusPayload }) =>
      updateSizeStatusApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(sizeQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: sizeQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}
