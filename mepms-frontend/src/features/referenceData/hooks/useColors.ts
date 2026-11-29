import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createColorApi,
  getColorByIdApi,
  listColorsApi,
  updateColorApi,
  updateColorStatusApi,
} from '../api/colorsApi';
import type {
  ColorListParams,
  CreateColorPayload,
  UpdateColorPayload,
  UpdateStatusPayload,
} from '../types';

export const colorQueryKeys = {
  all: ['colors'] as const,
  lists: () => [...colorQueryKeys.all, 'list'] as const,
  list: (params: ColorListParams) => [...colorQueryKeys.lists(), params] as const,
  details: () => [...colorQueryKeys.all, 'detail'] as const,
  detail: (id: number) => [...colorQueryKeys.details(), id] as const,
};

export function useColorsListQuery(params: ColorListParams, enabled = true) {
  return useQuery({
    queryKey: colorQueryKeys.list(params),
    queryFn: () => listColorsApi(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useColorDetailQuery(id: number | null, enabled = true) {
  return useQuery({
    queryKey: colorQueryKeys.detail(id ?? 0),
    queryFn: () => getColorByIdApi(id as number),
    enabled: enabled && id !== null && id > 0,
  });
}

export function useCreateColorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateColorPayload) => createColorApi(payload),
    onSuccess: async (created) => {
      queryClient.setQueryData(colorQueryKeys.detail(created.id), created);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: colorQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateColorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateColorPayload }) =>
      updateColorApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(colorQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: colorQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateColorStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateStatusPayload }) =>
      updateColorStatusApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(colorQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: colorQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}
