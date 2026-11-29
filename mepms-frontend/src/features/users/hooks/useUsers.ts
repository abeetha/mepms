import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createUserApi,
  getUserByIdApi,
  listUsersApi,
  updateUserApi,
  updateUserStatusApi,
} from '../api/usersApi';
import type {
  CreateUserPayload,
  UpdateUserPayload,
  UpdateUserStatusPayload,
  UserListParams,
} from '../types';

export const userQueryKeys = {
  all: ['users'] as const,
  lists: () => [...userQueryKeys.all, 'list'] as const,
  list: (params: UserListParams) => [...userQueryKeys.lists(), params] as const,
  details: () => [...userQueryKeys.all, 'detail'] as const,
  detail: (id: number) => [...userQueryKeys.details(), id] as const,
};

export function useUsersListQuery(params: UserListParams, enabled = true) {
  return useQuery({
    queryKey: userQueryKeys.list(params),
    queryFn: () => listUsersApi(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useUserDetailQuery(id: number | null, enabled = true) {
  return useQuery({
    queryKey: userQueryKeys.detail(id ?? 0),
    queryFn: () => getUserByIdApi(id as number),
    enabled: enabled && id !== null && id > 0,
  });
}

export function useCreateUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateUserPayload) => createUserApi(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: userQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateUserPayload }) =>
      updateUserApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(userQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: userQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}

export function useUpdateUserStatusMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateUserStatusPayload }) =>
      updateUserStatusApi(id, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(userQueryKeys.detail(updated.id), updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: userQueryKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });
}
