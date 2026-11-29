import { httpClient } from '../../../shared/api/httpClient';
import type { PageResponse } from '../../../shared/api/types';
import type {
  CreateRolePayload,
  PermissionListParams,
  PermissionRecord,
  RoleListParams,
  RoleRecord,
  UpdateRolePayload,
} from '../types';

export async function listRolesApi(params: RoleListParams): Promise<PageResponse<RoleRecord>> {
  const queryParams: Record<string, string | number> = {
    page: params.page,
    size: params.size,
  };
  if (params.search && params.search.trim().length > 0) {
    queryParams.search = params.search.trim();
  }
  if (params.sort && params.sort.trim().length > 0) {
    queryParams.sort = params.sort;
  }

  const response = await httpClient.get<PageResponse<RoleRecord>>('/roles', {
    params: queryParams,
  });
  return response.data;
}

export async function getRoleByIdApi(id: number): Promise<RoleRecord> {
  const response = await httpClient.get<RoleRecord>(`/roles/${id}`);
  return response.data;
}

export async function createRoleApi(payload: CreateRolePayload): Promise<RoleRecord> {
  const response = await httpClient.post<RoleRecord>('/roles', payload);
  return response.data;
}

export async function updateRoleApi(id: number, payload: UpdateRolePayload): Promise<RoleRecord> {
  const response = await httpClient.put<RoleRecord>(`/roles/${id}`, payload);
  return response.data;
}

export async function listPermissionsApi(
  params: PermissionListParams,
): Promise<PageResponse<PermissionRecord>> {
  const queryParams: Record<string, string | number> = {
    page: params.page,
    size: params.size,
  };
  if (params.module && params.module.trim().length > 0) {
    queryParams.module = params.module.trim();
  }
  if (params.search && params.search.trim().length > 0) {
    queryParams.search = params.search.trim();
  }
  if (params.sort && params.sort.trim().length > 0) {
    queryParams.sort = params.sort;
  }

  const response = await httpClient.get<PageResponse<PermissionRecord>>('/permissions', {
    params: queryParams,
  });
  return response.data;
}
