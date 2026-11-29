import { httpClient } from '../../../shared/api/httpClient';
import type { PageResponse } from '../../../shared/api/types';
import type {
  CreateUserPayload,
  UpdateUserPayload,
  UpdateUserStatusPayload,
  UserListParams,
  UserRecord,
} from '../types';

export async function listUsersApi(params: UserListParams): Promise<PageResponse<UserRecord>> {
  const queryParams: Record<string, string | number | boolean> = {
    page: params.page,
    size: params.size,
  };
  if (params.search && params.search.trim().length > 0) {
    queryParams.search = params.search.trim();
  }
  if (typeof params.active === 'boolean') {
    queryParams.active = params.active;
  }
  if (params.sort && params.sort.trim().length > 0) {
    queryParams.sort = params.sort;
  }

  const response = await httpClient.get<PageResponse<UserRecord>>('/users', {
    params: queryParams,
  });
  return response.data;
}

export async function getUserByIdApi(id: number): Promise<UserRecord> {
  const response = await httpClient.get<UserRecord>(`/users/${id}`);
  return response.data;
}

export async function createUserApi(payload: CreateUserPayload): Promise<UserRecord> {
  const response = await httpClient.post<UserRecord>('/users', payload);
  return response.data;
}

export async function updateUserApi(id: number, payload: UpdateUserPayload): Promise<UserRecord> {
  const body: UpdateUserPayload = {
    email: payload.email,
    fullName: payload.fullName,
    roleCodes: payload.roleCodes,
  };
  if (payload.newPassword && payload.newPassword.length > 0) {
    body.newPassword = payload.newPassword;
  }

  const response = await httpClient.put<UserRecord>(`/users/${id}`, body);
  return response.data;
}

export async function updateUserStatusApi(
  id: number,
  payload: UpdateUserStatusPayload,
): Promise<UserRecord> {
  const response = await httpClient.patch<UserRecord>(`/users/${id}/status`, payload);
  return response.data;
}
