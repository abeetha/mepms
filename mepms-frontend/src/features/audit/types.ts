export interface AuditLogRecord {
  id: number;
  actorId: number | null;
  actorUsername: string;
  module: string;
  entityType: string;
  entityId: string;
  action: string;
  beforeState: string | null;
  afterState: string | null;
  correlationId: string | null;
  occurredAt: string;
}

export interface AuditLogListParams {
  module?: string;
  action?: string;
  actor?: string;
  page: number;
  size: number;
}

export const AUDIT_MODULE_OPTIONS: readonly string[] = [
  'IDENTITY',
  'AUDIT',
  'MASTER_DATA',
  'BUYER',
  'STYLE',
  'MATERIAL',
  'ORDER',
  'BOM',
  'INVENTORY',
  'PLANNING',
  'CUTTING',
  'SEWING',
  'QUALITY',
  'FG',
  'SHIPMENT',
  'REPORTING',
];

export const AUDIT_ACTION_OPTIONS: readonly string[] = [
  'CREATE',
  'UPDATE',
  'STATUS_CHANGE',
  'LOGIN',
  'LOGOUT',
  'REFRESH_TOKEN_REUSE_DETECTED',
];
