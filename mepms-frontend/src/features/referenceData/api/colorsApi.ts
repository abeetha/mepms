import { httpClient } from '../../../shared/api/httpClient';
import type { PageResponse } from '../../../shared/api/types';
import type {
  ColorListParams,
  ColorRecord,
  CreateColorPayload,
  UpdateColorPayload,
  UpdateStatusPayload,
} from '../types';

const BASE_PATH = '/colors';

export async function listColorsApi(params: ColorListParams): Promise<PageResponse<ColorRecord>> {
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

  const response = await httpClient.get<PageResponse<ColorRecord>>(BASE_PATH, {
    params: queryParams,
  });
  return response.data;
}

export async function getColorByIdApi(id: number): Promise<ColorRecord> {
  const response = await httpClient.get<ColorRecord>(`${BASE_PATH}/${id}`);
  return response.data;
}

export async function createColorApi(payload: CreateColorPayload): Promise<ColorRecord> {
  const response = await httpClient.post<ColorRecord>(BASE_PATH, payload);
  return response.data;
}

export async function updateColorApi(
  id: number,
  payload: UpdateColorPayload,
): Promise<ColorRecord> {
  const response = await httpClient.put<ColorRecord>(`${BASE_PATH}/${id}`, payload);
  return response.data;
}

export async function updateColorStatusApi(
  id: number,
  payload: UpdateStatusPayload,
): Promise<ColorRecord> {
  const response = await httpClient.patch<ColorRecord>(`${BASE_PATH}/${id}/status`, payload);
  return response.data;
}
