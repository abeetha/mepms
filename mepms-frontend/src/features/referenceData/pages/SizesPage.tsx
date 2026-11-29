import { Fragment, useCallback, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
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
import AddOutlined from '@mui/icons-material/AddOutlined';
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { normalizeApiError } from '../../../shared/api/problemDetail';
import { useNotification } from '../../../shared/components/notifications/useNotification';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import {
  DataTable,
  type DataTableColumn,
  type SortDirection,
} from '../../../shared/components/ui/DataTable';
import { PageHeader } from '../../../shared/components/ui/PageHeader';
import { SearchInput } from '../../../shared/components/ui/SearchInput';
import { StatusChip } from '../../../shared/components/ui/StatusChip';
import { formatDateTime } from '../../../shared/utils/formatters';
import { PERMISSIONS } from '../../auth/permissions';
import { useAuth } from '../../auth/useAuth';
import { SizeDetailDialog } from '../components/SizeDetailDialog';
import { SizeFormDialog } from '../components/SizeFormDialog';
import {
  useCreateSizeMutation,
  useSizesListQuery,
  useUpdateSizeMutation,
  useUpdateSizeStatusMutation,
} from '../hooks/useSizes';
import type {
  ActiveFilterValue,
  CreateSizePayload,
  SizeRecord,
  UpdateSizePayload,
} from '../types';

export function SizesPage() {
  const { hasPermission } = useAuth();
  const { notifySuccess, notifyError } = useNotification();

  const canWrite = hasPermission(PERMISSIONS.MASTER_DATA_WRITE);

  const [search, setSearch] = useState('');
  const [sizeGroupFilter, setSizeGroupFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<ActiveFilterValue>('all');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [sortBy, setSortBy] = useState<string | undefined>(undefined);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const [detailId, setDetailId] = useState<number | null>(null);
  const [formState, setFormState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    target: SizeRecord | null;
  }>({ open: false, mode: 'create', target: null });
  const [statusTarget, setStatusTarget] = useState<{
    record: SizeRecord;
    nextActive: boolean;
  } | null>(null);

  const activeFilterParam = useMemo<boolean | null>(() => {
    if (statusFilter === 'active') return true;
    if (statusFilter === 'inactive') return false;
    return null;
  }, [statusFilter]);

  const listQuery = useSizesListQuery({
    search,
    sizeGroup: sizeGroupFilter.trim() || undefined,
    active: activeFilterParam,
    page,
    size,
    sort: sortBy ? `${sortBy},${sortDirection}` : undefined,
  });

  const createMutation = useCreateSizeMutation();
  const updateMutation = useUpdateSizeMutation();
  const statusMutation = useUpdateSizeStatusMutation();

  const handleSearchChange = useCallback((nextValue: string) => {
    setSearch(nextValue);
    setPage(0);
  }, []);

  const handleSizeGroupChange = useCallback((nextValue: string) => {
    setSizeGroupFilter(nextValue);
    setPage(0);
  }, []);

  const handleStatusFilterChange = (nextValue: ActiveFilterValue) => {
    setStatusFilter(nextValue);
    setPage(0);
  };

  const handleResetFilters = () => {
    setSearch('');
    setSizeGroupFilter('');
    setStatusFilter('all');
    setSortBy(undefined);
    setSortDirection('asc');
    setPage(0);
  };

  const handleSortChange = (field: string, direction: SortDirection) => {
    setSortBy(field);
    setSortDirection(direction);
    setPage(0);
  };

  const handleCreate = async (payload: CreateSizePayload) => {
    const created = await createMutation.mutateAsync(payload);
    setFormState({ open: false, mode: 'create', target: null });
    notifySuccess(`Size "${created.code}" created successfully.`);
  };

  const handleUpdate = async (id: number, payload: UpdateSizePayload) => {
    const updated = await updateMutation.mutateAsync({ id, payload });
    setFormState({ open: false, mode: 'edit', target: null });
    notifySuccess(`Size "${updated.code}" updated successfully.`);
  };

  const handleConfirmStatusChange = async () => {
    if (!statusTarget || statusMutation.isPending) {
      return;
    }
    try {
      const updated = await statusMutation.mutateAsync({
        id: statusTarget.record.id,
        payload: { active: statusTarget.nextActive },
      });
      setStatusTarget(null);
      notifySuccess(
        updated.active
          ? `Size "${updated.code}" has been activated.`
          : `Size "${updated.code}" has been deactivated.`,
      );
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      notifyError(normalized.detail);
      setStatusTarget(null);
    }
  };

  // Group current page sizes by sizeGroup ordered by sortOrder -> code -> id
  // so planners and merchandisers can immediately inspect the configured progression.
  const progressionByGroup = useMemo(() => {
    const rows = listQuery.data?.content ?? [];
    const grouped = new Map<string, SizeRecord[]>();
    for (const row of rows) {
      const bucket = grouped.get(row.sizeGroup) ?? [];
      bucket.push(row);
      grouped.set(row.sizeGroup, bucket);
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([group, items]) => ({
        group,
        items: [...items].sort((a, b) => {
          if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
          const codeCmp = a.code.localeCompare(b.code);
          return codeCmp !== 0 ? codeCmp : a.id - b.id;
        }),
      }));
  }, [listQuery.data]);

  const columns = useMemo<DataTableColumn<SizeRecord>[]>(
    () => [
      {
        id: 'code',
        label: 'Code',
        sortable: true,
        sortField: 'code',
        minWidth: 110,
        render: (row) => (
          <Typography variant="body2" sx={{ fontWeight: 700, fontFamily: 'monospace' }}>
            {row.code}
          </Typography>
        ),
      },
      {
        id: 'name',
        label: 'Size Name',
        sortable: true,
        sortField: 'name',
        minWidth: 170,
        render: (row) => (
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {row.name}
            </Typography>
            {row.description && (
              <Typography
                variant="caption"
                color="text.secondary"
                noWrap
                sx={{ display: 'block', maxWidth: 240 }}
              >
                {row.description}
              </Typography>
            )}
          </Box>
        ),
      },
      {
        id: 'sizeGroup',
        label: 'Size Group',
        sortable: true,
        sortField: 'sizeGroup',
        width: 145,
        render: (row) => (
          <Chip label={row.sizeGroup} size="small" color="primary" variant="outlined" />
        ),
      },
      {
        id: 'sortOrder',
        label: 'Sort Order',
        sortable: true,
        sortField: 'sortOrder',
        align: 'center',
        width: 120,
        render: (row) => (
          <Typography variant="body2" sx={{ fontWeight: 600, fontFamily: 'monospace' }}>
            {row.sortOrder}
          </Typography>
        ),
      },
      {
        id: 'active',
        label: 'Status',
        sortable: true,
        sortField: 'active',
        width: 110,
        render: (row) => (
          <StatusChip
            label={row.active ? 'Active' : 'Inactive'}
            tone={row.active ? 'success' : 'error'}
          />
        ),
      },
      {
        id: 'createdAt',
        label: 'Created',
        sortable: true,
        sortField: 'createdAt',
        minWidth: 165,
        render: (row) => (
          <Typography variant="caption" color="text.secondary">
            {formatDateTime(row.createdAt)}
          </Typography>
        ),
      },
      {
        id: 'actions',
        label: 'Actions',
        align: 'right',
        width: canWrite ? 144 : 80,
        render: (row) => (
          <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
            <Tooltip title="View size details">
              <IconButton
                size="small"
                aria-label={`View details for ${row.code}`}
                onClick={() => setDetailId(row.id)}
              >
                <VisibilityOutlined fontSize="small" />
              </IconButton>
            </Tooltip>

            {canWrite && (
              <>
                <Tooltip title="Edit size">
                  <IconButton
                    size="small"
                    aria-label={`Edit ${row.code}`}
                    onClick={() => setFormState({ open: true, mode: 'edit', target: row })}
                  >
                    <EditOutlined fontSize="small" />
                  </IconButton>
                </Tooltip>

                <Tooltip title={row.active ? 'Deactivate size' : 'Activate size'}>
                  <span>
                    <IconButton
                      size="small"
                      color={row.active ? 'error' : 'success'}
                      aria-label={row.active ? `Deactivate ${row.code}` : `Activate ${row.code}`}
                      disabled={statusMutation.isPending}
                      onClick={() => setStatusTarget({ record: row, nextActive: !row.active })}
                    >
                      {row.active ? (
                        <BlockOutlined fontSize="small" />
                      ) : (
                        <CheckCircleOutlined fontSize="small" />
                      )}
                    </IconButton>
                  </span>
                </Tooltip>
              </>
            )}
          </Stack>
        ),
      },
    ],
    [canWrite, statusMutation.isPending],
  );

  const hasFilters =
    search.trim().length > 0 || sizeGroupFilter.trim().length > 0 || statusFilter !== 'all';

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Sizes"
        subtitle="Manage garment sizes and progression order across alphanumeric, numeric, and specialty size groups."
        actions={
          canWrite ? (
            <Button
              variant="contained"
              startIcon={<AddOutlined fontSize="small" />}
              onClick={() => setFormState({ open: true, mode: 'create', target: null })}
            >
              Create Size
            </Button>
          ) : undefined
        }
      />

      {!listQuery.isPending && !listQuery.error && progressionByGroup.length > 0 && (
        <Card aria-label="Configured size progression">
          <CardContent sx={{ py: 1.75, '&:last-child': { pb: 1.75 } }}>
            <Typography
              variant="overline"
              color="text.secondary"
              sx={{ display: 'block', mb: 1, fontWeight: 700 }}
            >
              Configured Size Progression (Ordered by Group &amp; Sort Order)
            </Typography>
            <Stack spacing={1.25}>
              {progressionByGroup.map(({ group, items }) => (
                <Stack
                  key={group}
                  direction="row"
                  spacing={1}
                  sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.75 }}
                >
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, minWidth: 96, color: 'text.secondary' }}
                  >
                    {group}
                  </Typography>
                  {items.map((item, idx) => (
                    <Fragment key={item.id}>
                      {idx > 0 && (
                        <Typography variant="caption" color="text.disabled" aria-hidden="true">
                          →
                        </Typography>
                      )}
                      <Chip
                        label={`${item.code} (${item.sortOrder})`}
                        size="small"
                        color={item.active ? 'primary' : 'default'}
                        variant={item.active ? 'outlined' : 'filled'}
                        sx={{
                          fontFamily: 'monospace',
                          fontWeight: 600,
                          opacity: item.active ? 1 : 0.65,
                        }}
                      />
                    </Fragment>
                  ))}
                </Stack>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}

      <DataTable
        columns={columns}
        rows={listQuery.data?.content ?? []}
        rowKey={(row) => row.id}
        ariaLabel="Sizes table"
        isLoading={listQuery.isPending}
        error={listQuery.error}
        onRetry={() => void listQuery.refetch()}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortChange={handleSortChange}
        emptyState={{
          title: hasFilters ? 'No matching sizes' : 'No sizes found',
          description: hasFilters
            ? 'Try adjusting your search query, size group filter, or status filter.'
            : 'Create your first garment size and sort order to build size-ratio matrices.',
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
              value={search}
              onChange={handleSearchChange}
              label="Search sizes"
              placeholder="Search by code, name, group, or description..."
              sx={{ minWidth: { md: 260 }, flexGrow: { md: 1 }, maxWidth: { md: 380 } }}
            />

            <SearchInput
              value={sizeGroupFilter}
              onChange={handleSizeGroupChange}
              label="Filter by size group"
              placeholder="Exact group (e.g., ALPHA)..."
              maxLength={30}
              sx={{ minWidth: { md: 210 }, maxWidth: { md: 240 } }}
            />

            <FormControl size="small" sx={{ minWidth: 160 }}>
              <InputLabel id="size-status-filter-label">Status</InputLabel>
              <Select
                labelId="size-status-filter-label"
                id="size-status-filter"
                value={statusFilter}
                label="Status"
                onChange={(event) =>
                  handleStatusFilterChange(event.target.value as ActiveFilterValue)
                }
              >
                <MenuItem value="all">All Statuses</MenuItem>
                <MenuItem value="active">Active Only</MenuItem>
                <MenuItem value="inactive">Inactive Only</MenuItem>
              </Select>
            </FormControl>

            {(hasFilters || sortBy !== undefined) && (
              <Button variant="text" size="small" onClick={handleResetFilters}>
                Reset
              </Button>
            )}
          </Stack>
        }
        pagination={
          listQuery.data
            ? {
                page: listQuery.data.page,
                size: listQuery.data.size,
                totalElements: listQuery.data.totalElements,
                onPageChange: setPage,
                onSizeChange: (nextSize) => {
                  setSize(nextSize);
                  setPage(0);
                },
              }
            : undefined
        }
      />

      <SizeDetailDialog
        open={detailId !== null}
        sizeId={detailId}
        canWrite={canWrite}
        onClose={() => setDetailId(null)}
        onEdit={(target) => setFormState({ open: true, mode: 'edit', target })}
      />

      {canWrite && (
        <SizeFormDialog
          open={formState.open}
          mode={formState.mode}
          initialRecord={formState.target}
          isSubmitting={createMutation.isPending || updateMutation.isPending}
          onClose={() => setFormState((prev) => ({ ...prev, open: false }))}
          onCreate={handleCreate}
          onUpdate={handleUpdate}
        />
      )}

      <ConfirmDialog
        open={statusTarget !== null}
        title={
          statusTarget?.nextActive
            ? `Activate size "${statusTarget.record.code}"?`
            : `Deactivate size "${statusTarget?.record.code ?? ''}"?`
        }
        description={
          statusTarget?.nextActive
            ? 'This size will become available for selection on new garment styles.'
            : 'Deactivating this size prevents assigning it to new styles while preserving historical orders and cut bundles.'
        }
        confirmLabel={statusTarget?.nextActive ? 'Activate Size' : 'Deactivate Size'}
        confirmColor={statusTarget?.nextActive ? 'primary' : 'error'}
        isLoading={statusMutation.isPending}
        onCancel={() => setStatusTarget(null)}
        onConfirm={() => void handleConfirmStatusChange()}
      />
    </Stack>
  );
}

export default SizesPage;
