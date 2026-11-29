import { httpClient } from '../../../shared/api/httpClient';
import type { PageResponse } from '../../../shared/api/types';
import type { AuditLogListParams, AuditLogRecord } from '../types';

export async function listAuditLogsApi(
  params: AuditLogListParams,
): Promise<PageResponse<AuditLogRecord>> {
  const queryParams: Record<string, string | number> = {
    page: params.page,
    size: params.size,
  };
  if (params.module && params.module.trim().length > 0) {
    queryParams.module = params.module.trim();
  }
  if (params.action && params.action.trim().length > 0) {
    queryParams.action = params.action.trim();
  }
  if (params.actor && params.actor.trim().length > 0) {
    queryParams.actor = params.actor.trim();
  }

  const response = await httpClient.get<PageResponse<AuditLogRecord>>('/audit-logs', {
    params: queryParams,
  });
  return response.data;
}
