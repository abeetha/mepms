import { httpClient } from '../../../shared/api/httpClient';
import type { PageResponse } from '../../../shared/api/types';
import type {
  CreateSizePayload,
  SizeListParams,
  SizeRecord,
  UpdateSizePayload,
  UpdateStatusPayload,
} from '../types';

const BASE_PATH = '/sizes';

export async function listSizesApi(params: SizeListParams): Promise<PageResponse<SizeRecord>> {
  const queryParams: Record<string, string | number | boolean> = {
    page: params.page,
    size: params.size,
  };
  if (params.search && params.search.trim().length > 0) {
    queryParams.search = params.search.trim();
  }
  if (params.sizeGroup && params.sizeGroup.trim().length > 0) {
    queryParams.sizeGroup = params.sizeGroup.trim();
  }
  if (typeof params.active === 'boolean') {
    queryParams.active = params.active;
  }
  if (params.sort && params.sort.trim().length > 0) {
    queryParams.sort = params.sort;
  }

  const response = await httpClient.get<PageResponse<SizeRecord>>(BASE_PATH, {
    params: queryParams,
  });
  return response.data;
}

export async function getSizeByIdApi(id: number): Promise<SizeRecord> {
  const response = await httpClient.get<SizeRecord>(`${BASE_PATH}/${id}`);
  return response.data;
}

export async function createSizeApi(payload: CreateSizePayload): Promise<SizeRecord> {
  const response = await httpClient.post<SizeRecord>(BASE_PATH, payload);
  return response.data;
}

export async function updateSizeApi(id: number, payload: UpdateSizePayload): Promise<SizeRecord> {
  const response = await httpClient.put<SizeRecord>(`${BASE_PATH}/${id}`, payload);
  return response.data;
}

export async function updateSizeStatusApi(
  id: number,
  payload: UpdateStatusPayload,
): Promise<SizeRecord> {
  const response = await httpClient.patch<SizeRecord>(`${BASE_PATH}/${id}/status`, payload);
  return response.data;
}
