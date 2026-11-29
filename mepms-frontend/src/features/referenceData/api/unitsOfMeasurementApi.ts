import { httpClient } from '../../../shared/api/httpClient';
import type { PageResponse } from '../../../shared/api/types';
import type {
  CreateUnitOfMeasurementPayload,
  UnitOfMeasurementListParams,
  UnitOfMeasurementRecord,
  UpdateStatusPayload,
  UpdateUnitOfMeasurementPayload,
} from '../types';

const BASE_PATH = '/units-of-measurement';

export async function listUnitsOfMeasurementApi(
  params: UnitOfMeasurementListParams,
): Promise<PageResponse<UnitOfMeasurementRecord>> {
  const queryParams: Record<string, string | number | boolean> = {
    page: params.page,
    size: params.size,
  };
  if (params.search && params.search.trim().length > 0) {
    queryParams.search = params.search.trim();
  }
  if (params.category && params.category.trim().length > 0) {
    queryParams.category = params.category.trim();
  }
  if (typeof params.active === 'boolean') {
    queryParams.active = params.active;
  }
  if (params.sort && params.sort.trim().length > 0) {
    queryParams.sort = params.sort;
  }

  const response = await httpClient.get<PageResponse<UnitOfMeasurementRecord>>(BASE_PATH, {
    params: queryParams,
  });
  return response.data;
}

export async function getUnitOfMeasurementByIdApi(id: number): Promise<UnitOfMeasurementRecord> {
  const response = await httpClient.get<UnitOfMeasurementRecord>(`${BASE_PATH}/${id}`);
  return response.data;
}

export async function createUnitOfMeasurementApi(
  payload: CreateUnitOfMeasurementPayload,
): Promise<UnitOfMeasurementRecord> {
  const response = await httpClient.post<UnitOfMeasurementRecord>(BASE_PATH, payload);
  return response.data;
}

export async function updateUnitOfMeasurementApi(
  id: number,
  payload: UpdateUnitOfMeasurementPayload,
): Promise<UnitOfMeasurementRecord> {
  const response = await httpClient.put<UnitOfMeasurementRecord>(`${BASE_PATH}/${id}`, payload);
  return response.data;
}

export async function updateUnitOfMeasurementStatusApi(
  id: number,
  payload: UpdateStatusPayload,
): Promise<UnitOfMeasurementRecord> {
  const response = await httpClient.patch<UnitOfMeasurementRecord>(
    `${BASE_PATH}/${id}/status`,
    payload,
  );
  return response.data;
}
