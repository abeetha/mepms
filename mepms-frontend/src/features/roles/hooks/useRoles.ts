import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createRoleApi,
  getRoleByIdApi,
  listPermissionsApi,
  listRolesApi,
  updateRoleApi,
} from '../api/rolesApi';
import type {
  CreateRolePayload,
  PermissionListParams,
  RoleListParams,
  UpdateRolePayload,
} from '../types';

export const roleQueryKeys = {
  all: ['roles'] as const,
  lists: () => [...roleQueryKeys.all, 'list'] as const,
  list: (params: RoleListParams) => [...roleQueryKeys.lists(), params] as const,
  details: () => [...roleQueryKeys.all, 'detail'] as const,
  detail: (id: number) => [...roleQueryKeys.details(), id] as const,
  permissions: (params: PermissionListParams) => ['permissions', params] as const,
};

export function useRolesListQuery(params: RoleListParams, enabled = true) {
  return useQuery({
    queryKey: roleQueryKeys.list(params),
    queryFn: () => listRolesApi(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useAllRolesQuery(enabled = true) {
  return useRolesListQuery({ page: 0, size: 100, sort: 'code,asc' }, enabled);
}

export function useRoleDetailQuery(id: number | null, enabled = true) {
  return useQuery({
    queryKey: roleQueryKeys.detail(id ?? 0),
    queryFn: () => getRoleByIdApi(id as number),
    enabled: enabled && id !== null && id > 0,
  });
}

export function usePermissionsQuery(
  params: PermissionListParams = { page: 0, size: 100, sort: 'module,asc' },
  enabled = true,
) {
  return useQuery({
    queryKey: roleQueryKeys.permissions(params),
    queryFn: () => listPermissionsApi(params),
    enabled,
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
}

export function useCreateRoleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateRolePayload) => createRoleApi(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: roleQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateRoleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateRolePayload }) =>
      updateRoleApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(roleQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: roleQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}
