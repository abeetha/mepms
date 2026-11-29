import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listAuditLogsApi } from '../api/auditApi';
import type { AuditLogListParams } from '../types';

export const auditQueryKeys = {
  all: ['audit-logs'] as const,
  list: (params: AuditLogListParams) => [...auditQueryKeys.all, 'list', params] as const,
};

export function useAuditLogsQuery(params: AuditLogListParams, enabled = true) {
  return useQuery({
    queryKey: auditQueryKeys.list(params),
    queryFn: () => listAuditLogsApi(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}
