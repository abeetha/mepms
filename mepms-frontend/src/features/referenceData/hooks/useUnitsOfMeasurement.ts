import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createUnitOfMeasurementApi,
  getUnitOfMeasurementByIdApi,
  listUnitsOfMeasurementApi,
  updateUnitOfMeasurementApi,
  updateUnitOfMeasurementStatusApi,
} from '../api/unitsOfMeasurementApi';
import type {
  CreateUnitOfMeasurementPayload,
  UnitOfMeasurementListParams,
  UpdateStatusPayload,
  UpdateUnitOfMeasurementPayload,
} from '../types';

export const uomQueryKeys = {
  all: ['units-of-measurement'] as const,
  lists: () => [...uomQueryKeys.all, 'list'] as const,
  list: (params: UnitOfMeasurementListParams) => [...uomQueryKeys.lists(), params] as const,
  details: () => [...uomQueryKeys.all, 'detail'] as const,
  detail: (id: number) => [...uomQueryKeys.details(), id] as const,
};

export function useUnitsOfMeasurementListQuery(
  params: UnitOfMeasurementListParams,
  enabled = true,
) {
  return useQuery({
    queryKey: uomQueryKeys.list(params),
    queryFn: () => listUnitsOfMeasurementApi(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useUnitOfMeasurementDetailQuery(id: number | null, enabled = true) {
  return useQuery({
    queryKey: uomQueryKeys.detail(id ?? 0),
    queryFn: () => getUnitOfMeasurementByIdApi(id as number),
    enabled: enabled && id !== null && id > 0,
  });
}

export function useCreateUnitOfMeasurementMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateUnitOfMeasurementPayload) => createUnitOfMeasurementApi(payload),
    onSuccess: async (created) => {
      queryClient.setQueryData(uomQueryKeys.detail(created.id), created);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: uomQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateUnitOfMeasurementMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateUnitOfMeasurementPayload }) =>
      updateUnitOfMeasurementApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(uomQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: uomQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateUnitOfMeasurementStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateStatusPayload }) =>
      updateUnitOfMeasurementStatusApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(uomQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: uomQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}
