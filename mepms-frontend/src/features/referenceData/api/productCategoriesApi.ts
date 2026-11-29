import { httpClient } from '../../../shared/api/httpClient';
import type { PageResponse } from '../../../shared/api/types';
import type {
  CreateProductCategoryPayload,
  ProductCategoryListParams,
  ProductCategoryRecord,
  UpdateProductCategoryPayload,
  UpdateStatusPayload,
} from '../types';

const BASE_PATH = '/product-categories';

export async function listProductCategoriesApi(
  params: ProductCategoryListParams,
): Promise<PageResponse<ProductCategoryRecord>> {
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

  const response = await httpClient.get<PageResponse<ProductCategoryRecord>>(BASE_PATH, {
    params: queryParams,
  });
  return response.data;
}

export async function getProductCategoryByIdApi(id: number): Promise<ProductCategoryRecord> {
  const response = await httpClient.get<ProductCategoryRecord>(`${BASE_PATH}/${id}`);
  return response.data;
}

export async function createProductCategoryApi(
  payload: CreateProductCategoryPayload,
): Promise<ProductCategoryRecord> {
  const response = await httpClient.post<ProductCategoryRecord>(BASE_PATH, payload);
  return response.data;
}

export async function updateProductCategoryApi(
  id: number,
  payload: UpdateProductCategoryPayload,
): Promise<ProductCategoryRecord> {
  const response = await httpClient.put<ProductCategoryRecord>(`${BASE_PATH}/${id}`, payload);
  return response.data;
}

export async function updateProductCategoryStatusApi(
  id: number,
  payload: UpdateStatusPayload,
): Promise<ProductCategoryRecord> {
  const response = await httpClient.patch<ProductCategoryRecord>(
    `${BASE_PATH}/${id}/status`,
    payload,
  );
  return response.data;
}
