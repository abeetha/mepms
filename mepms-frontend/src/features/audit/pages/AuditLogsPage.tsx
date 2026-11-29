import { useCallback, useMemo, useState } from 'react';
import {
  Button,
  Chip,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import Refresh from '@mui/icons-material/Refresh';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { DataTable, type DataTableColumn } from '../../../shared/components/ui/DataTable';
import { PageHeader } from '../../../shared/components/ui/PageHeader';
import { SearchInput } from '../../../shared/components/ui/SearchInput';
import { StatusChip, type StatusTone } from '../../../shared/components/ui/StatusChip';
import { formatDateTime } from '../../../shared/utils/formatters';
import { AuditDetailDialog } from '../components/AuditDetailDialog';
import { useAuditLogsQuery } from '../hooks/useAuditLogs';
import {
  AUDIT_ACTION_OPTIONS,
  AUDIT_MODULE_OPTIONS,
  type AuditLogRecord,
} from '../types';

function toneForAction(action: string): StatusTone {
  switch (action.toUpperCase()) {
    case 'CREATE':
      return 'success';
    case 'UPDATE':
      return 'info';
    case 'STATUS_CHANGE':
      return 'warning';
    case 'LOGIN':
      return 'primary';
    case 'REFRESH_TOKEN_REUSE_DETECTED':
      return 'error';
    default:
      return 'default';
  }
}

export function AuditLogsPage() {
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [actorFilter, setActorFilter] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [selectedEntry, setSelectedEntry] = useState<AuditLogRecord | null>(null);

  const auditQuery = useAuditLogsQuery({
    module: moduleFilter === 'ALL' ? undefined : moduleFilter,
    action: actionFilter === 'ALL' ? undefined : actionFilter,
    actor: actorFilter.trim() || undefined,
    page,
    size,
  });

  const handleActorChange = useCallback((nextValue: string) => {
    setActorFilter(nextValue);
    setPage(0);
  }, []);

  const handleResetFilters = () => {
    setModuleFilter('ALL');
    setActionFilter('ALL');
    setActorFilter('');
    setPage(0);
  };

  const hasFilters =
    moduleFilter !== 'ALL' || actionFilter !== 'ALL' || actorFilter.trim().length > 0;

  const columns = useMemo<DataTableColumn<AuditLogRecord>[]>(
    () => [
      {
        id: 'occurredAt',
        label: 'Timestamp',
        minWidth: 175,
        render: (row) => (
          <Typography variant="caption" sx={{ whiteSpace: 'nowrap' }}>
            {formatDateTime(row.occurredAt)}
          </Typography>
        ),
      },
      {
        id: 'actorUsername',
        label: 'Actor',
        minWidth: 140,
        render: (row) => (
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {row.actorUsername}
          </Typography>
        ),
      },
      {
        id: 'module',
        label: 'Module',
        width: 120,
        render: (row) => <Chip label={row.module} size="small" variant="outlined" />,
      },
      {
        id: 'action',
        label: 'Action',
        minWidth: 140,
        render: (row) => <StatusChip label={row.action} tone={toneForAction(row.action)} />,
      },
      {
        id: 'entity',
        label: 'Entity',
        minWidth: 150,
        render: (row) => (
          <Typography variant="body2">
            {row.entityType}{' '}
            <Typography component="span" variant="caption" color="text.secondary">
              #{row.entityId}
            </Typography>
          </Typography>
        ),
      },
      {
        id: 'correlationId',
        label: 'Correlation ID',
        minWidth: 130,
        render: (row) => (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontFamily: 'monospace' }}
            title={row.correlationId ?? undefined}
          >
            {row.correlationId ? `${row.correlationId.slice(0, 8)}…` : '—'}
          </Typography>
        ),
      },
      {
        id: 'details',
        label: 'Details',
        align: 'right',
        width: 76,
        render: (row) => (
          <Tooltip title="Inspect before/after state">
            <IconButton
              size="small"
              aria-label={`View audit event ${row.id}`}
              onClick={(event) => {
                event.stopPropagation();
                setSelectedEntry(row);
              }}
            >
              <VisibilityOutlined fontSize="small" />
            </IconButton>
          </Tooltip>
        ),
      },
    ],
    [],
  );

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Audit Logs"
        subtitle="Immutable record of administrative actions, authentication events, and state transitions."
        actions={
          <Button
            variant="outlined"
            startIcon={<Refresh fontSize="small" />}
            disabled={auditQuery.isFetching}
            onClick={() => void auditQuery.refetch()}
          >
            Refresh
          </Button>
        }
      />

      <DataTable
        columns={columns}
        rows={auditQuery.data?.content ?? []}
        rowKey={(row) => row.id}
        ariaLabel="Audit logs table"
        isLoading={auditQuery.isPending}
        error={auditQuery.error}
        onRetry={() => void auditQuery.refetch()}
        onRowClick={(row) => setSelectedEntry(row)}
        emptyState={{
          title: hasFilters ? 'No matching audit events' : 'No audit events recorded yet',
          description: hasFilters
            ? 'Try adjusting the module, action, or actor filter.'
            : 'Security and administrative events will appear here automatically.',
          action: hasFilters ? (
            <Button variant="outlined" size="small" onClick={handleResetFilters}>
              Clear Filters
            </Button>
          ) : undefined,
        }}
        toolbar={
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={2}
            sx={{
              p: 2,
              borderBottom: '1px solid',
              borderColor: 'divider',
              alignItems: { xs: 'stretch', md: 'center' },
            }}
          >
            <SearchInput
              value={actorFilter}
              onChange={handleActorChange}
              label="Filter by actor"
              placeholder="Search actor username..."
              sx={{ minWidth: { md: 240 }, flexGrow: { md: 1 }, maxWidth: { md: 320 } }}
            />

            <FormControl size="small" sx={{ minWidth: 170 }}>
              <InputLabel id="audit-module-filter-label">Module</InputLabel>
              <Select
                labelId="audit-module-filter-label"
                id="audit-module-filter"
                value={moduleFilter}
                label="Module"
                onChange={(event) => {
                  setModuleFilter(event.target.value);
                  setPage(0);
                }}
              >
                <MenuItem value="ALL">All Modules</MenuItem>
                {AUDIT_MODULE_OPTIONS.map((mod) => (
                  <MenuItem key={mod} value={mod}>
                    {mod}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 210 }}>
              <InputLabel id="audit-action-filter-label">Action</InputLabel>
              <Select
                labelId="audit-action-filter-label"
                id="audit-action-filter"
                value={actionFilter}
                label="Action"
                onChange={(event) => {
                  setActionFilter(event.target.value);
                  setPage(0);
                }}
              >
                <MenuItem value="ALL">All Actions</MenuItem>
                {AUDIT_ACTION_OPTIONS.map((act) => (
                  <MenuItem key={act} value={act}>
                    {act}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {hasFilters && (
              <Button variant="text" size="small" onClick={handleResetFilters}>
                Reset
              </Button>
            )}
          </Stack>
        }
        pagination={
          auditQuery.data
            ? {
                page: auditQuery.data.page,
                size: auditQuery.data.size,
                totalElements: auditQuery.data.totalElements,
                onPageChange: setPage,
                onSizeChange: (nextSize) => {
                  setSize(nextSize);
                  setPage(0);
                },
              }
            : undefined
        }
      />

      <AuditDetailDialog
        open={selectedEntry !== null}
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
      />
    </Stack>
  );
}

export default AuditLogsPage;
