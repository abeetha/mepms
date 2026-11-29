import { httpClient } from '../../../shared/api/httpClient';
import type { PageResponse } from '../../../shared/api/types';
import type {
  CreateMaterialCategoryPayload,
  MaterialCategoryListParams,
  MaterialCategoryRecord,
  UpdateMaterialCategoryPayload,
  UpdateStatusPayload,
} from '../types';

const BASE_PATH = '/material-categories';

export async function listMaterialCategoriesApi(
  params: MaterialCategoryListParams,
): Promise<PageResponse<MaterialCategoryRecord>> {
  const queryParams: Record<string, string | number | boolean> = {
    page: params.page,
    size: params.size,
  };
  if (params.search && params.search.trim().length > 0) {
    queryParams.search = params.search.trim();
  }
  if (params.materialType && params.materialType.trim().length > 0) {
    queryParams.materialType = params.materialType.trim();
  }
  if (typeof params.active === 'boolean') {
    queryParams.active = params.active;
  }
  if (params.sort && params.sort.trim().length > 0) {
    queryParams.sort = params.sort;
  }

  const response = await httpClient.get<PageResponse<MaterialCategoryRecord>>(BASE_PATH, {
    params: queryParams,
  });
  return response.data;
}

export async function getMaterialCategoryByIdApi(id: number): Promise<MaterialCategoryRecord> {
  const response = await httpClient.get<MaterialCategoryRecord>(`${BASE_PATH}/${id}`);
  return response.data;
}

export async function createMaterialCategoryApi(
  payload: CreateMaterialCategoryPayload,
): Promise<MaterialCategoryRecord> {
  const response = await httpClient.post<MaterialCategoryRecord>(BASE_PATH, payload);
  return response.data;
}

export async function updateMaterialCategoryApi(
  id: number,
  payload: UpdateMaterialCategoryPayload,
): Promise<MaterialCategoryRecord> {
  const response = await httpClient.put<MaterialCategoryRecord>(`${BASE_PATH}/${id}`, payload);
  return response.data;
}

export async function updateMaterialCategoryStatusApi(
  id: number,
  payload: UpdateStatusPayload,
): Promise<MaterialCategoryRecord> {
  const response = await httpClient.patch<MaterialCategoryRecord>(
    `${BASE_PATH}/${id}/status`,
    payload,
  );
  return response.data;
}
