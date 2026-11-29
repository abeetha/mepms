import { useCallback, useMemo, useState } from 'react';
import {
  Box,
  Button,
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
import { UnitOfMeasurementDetailDialog } from '../components/UnitOfMeasurementDetailDialog';
import { UnitOfMeasurementFormDialog } from '../components/UnitOfMeasurementFormDialog';
import {
  useCreateUnitOfMeasurementMutation,
  useUnitsOfMeasurementListQuery,
  useUpdateUnitOfMeasurementMutation,
  useUpdateUnitOfMeasurementStatusMutation,
} from '../hooks/useUnitsOfMeasurement';
import {
  UOM_CATEGORIES,
  type ActiveFilterValue,
  type CreateUnitOfMeasurementPayload,
  type UnitOfMeasurementRecord,
  type UomCategory,
  type UpdateUnitOfMeasurementPayload,
} from '../types';

type CategoryFilterValue = 'ALL' | UomCategory;

export function UnitsOfMeasurementPage() {
  const { hasPermission } = useAuth();
  const { notifySuccess, notifyError } = useNotification();

  const canWrite = hasPermission(PERMISSIONS.MASTER_DATA_WRITE);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterValue>('ALL');
  const [statusFilter, setStatusFilter] = useState<ActiveFilterValue>('all');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [sortBy, setSortBy] = useState<string | undefined>(undefined);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const [detailId, setDetailId] = useState<number | null>(null);
  const [formState, setFormState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    target: UnitOfMeasurementRecord | null;
  }>({ open: false, mode: 'create', target: null });
  const [statusTarget, setStatusTarget] = useState<{
    record: UnitOfMeasurementRecord;
    nextActive: boolean;
  } | null>(null);

  const activeFilterParam = useMemo<boolean | null>(() => {
    if (statusFilter === 'active') return true;
    if (statusFilter === 'inactive') return false;
    return null;
  }, [statusFilter]);

  const listQuery = useUnitsOfMeasurementListQuery({
    search,
    category: categoryFilter === 'ALL' ? '' : categoryFilter,
    active: activeFilterParam,
    page,
    size,
    sort: sortBy ? `${sortBy},${sortDirection}` : undefined,
  });

  const createMutation = useCreateUnitOfMeasurementMutation();
  const updateMutation = useUpdateUnitOfMeasurementMutation();
  const statusMutation = useUpdateUnitOfMeasurementStatusMutation();

  const handleSearchChange = useCallback((nextValue: string) => {
    setSearch(nextValue);
    setPage(0);
  }, []);

  const handleCategoryChange = (nextValue: CategoryFilterValue) => {
    setCategoryFilter(nextValue);
    setPage(0);
  };

  const handleStatusFilterChange = (nextValue: ActiveFilterValue) => {
    setStatusFilter(nextValue);
    setPage(0);
  };

  const handleResetFilters = () => {
    setSearch('');
    setCategoryFilter('ALL');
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

  const handleCreate = async (payload: CreateUnitOfMeasurementPayload) => {
    const created = await createMutation.mutateAsync(payload);
    setFormState({ open: false, mode: 'create', target: null });
    notifySuccess(`Unit "${created.code}" created successfully.`);
  };

  const handleUpdate = async (id: number, payload: UpdateUnitOfMeasurementPayload) => {
    const updated = await updateMutation.mutateAsync({ id, payload });
    setFormState({ open: false, mode: 'edit', target: null });
    notifySuccess(`Unit "${updated.code}" updated successfully.`);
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
          ? `Unit "${updated.code}" has been activated.`
          : `Unit "${updated.code}" has been deactivated.`,
      );
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      notifyError(normalized.detail);
      setStatusTarget(null);
    }
  };

  const columns = useMemo<DataTableColumn<UnitOfMeasurementRecord>[]>(
    () => [
      {
        id: 'code',
        label: 'Code',
        sortable: true,
        sortField: 'code',
        minWidth: 120,
        render: (row) => (
          <Typography variant="body2" sx={{ fontWeight: 700, fontFamily: 'monospace' }}>
            {row.code}
          </Typography>
        ),
      },
      {
        id: 'name',
        label: 'Unit Name',
        sortable: true,
        sortField: 'name',
        minWidth: 190,
        render: (row) => (
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {row.name}
            </Typography>
            {row.description && (
              <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', maxWidth: 280 }}>
                {row.description}
              </Typography>
            )}
          </Box>
        ),
      },
      {
        id: 'symbol',
        label: 'Symbol',
        width: 100,
        render: (row) => (
          <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
            {row.symbol}
          </Typography>
        ),
      },
      {
        id: 'category',
        label: 'Category',
        sortable: true,
        sortField: 'category',
        width: 130,
        render: (row) => <StatusChip label={row.category} tone="primary" />,
      },
      {
        id: 'decimalPrecision',
        label: 'Precision',
        align: 'center',
        width: 110,
        render: (row) => <Typography variant="body2">{row.decimalPrecision} dec</Typography>,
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
            <Tooltip title="View unit details">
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
                <Tooltip title="Edit unit">
                  <IconButton
                    size="small"
                    aria-label={`Edit ${row.code}`}
                    onClick={() => setFormState({ open: true, mode: 'edit', target: row })}
                  >
                    <EditOutlined fontSize="small" />
                  </IconButton>
                </Tooltip>

                <Tooltip title={row.active ? 'Deactivate unit' : 'Activate unit'}>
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
    search.trim().length > 0 || categoryFilter !== 'ALL' || statusFilter !== 'all';

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Units of Measurement"
        subtitle="Manage standardized measurement units used across materials, bills of materials, and inventory."
        actions={
          canWrite ? (
            <Button
              variant="contained"
              startIcon={<AddOutlined fontSize="small" />}
              onClick={() => setFormState({ open: true, mode: 'create', target: null })}
            >
              Create Unit
            </Button>
          ) : undefined
        }
      />

      <DataTable
        columns={columns}
        rows={listQuery.data?.content ?? []}
        rowKey={(row) => row.id}
        ariaLabel="Units of measurement table"
        isLoading={listQuery.isPending}
        error={listQuery.error}
        onRetry={() => void listQuery.refetch()}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortChange={handleSortChange}
        emptyState={{
          title: hasFilters ? 'No matching units of measurement' : 'No units of measurement found',
          description: hasFilters
            ? 'Try adjusting your search query, category filter, or status filter.'
            : 'Create your first unit of measurement to standardize material quantities.',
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
              label="Search units"
              placeholder="Search by code, name, symbol, or description..."
              sx={{ minWidth: { md: 280 }, flexGrow: { md: 1 }, maxWidth: { md: 400 } }}
            />

            <FormControl size="small" sx={{ minWidth: 170 }}>
              <InputLabel id="uom-category-filter-label">Category</InputLabel>
              <Select
                labelId="uom-category-filter-label"
                id="uom-category-filter"
                value={categoryFilter}
                label="Category"
                onChange={(event) => handleCategoryChange(event.target.value as CategoryFilterValue)}
              >
                <MenuItem value="ALL">All Categories</MenuItem>
                {UOM_CATEGORIES.map((category) => (
                  <MenuItem key={category} value={category}>
                    {category}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 160 }}>
              <InputLabel id="uom-status-filter-label">Status</InputLabel>
              <Select
                labelId="uom-status-filter-label"
                id="uom-status-filter"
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

            {hasFilters && (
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

      <UnitOfMeasurementDetailDialog
        open={detailId !== null}
        uomId={detailId}
        canWrite={canWrite}
        onClose={() => setDetailId(null)}
        onEdit={(target) => setFormState({ open: true, mode: 'edit', target })}
      />

      {canWrite && (
        <UnitOfMeasurementFormDialog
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
            ? `Activate unit "${statusTarget.record.code}"?`
            : `Deactivate unit "${statusTarget?.record.code ?? ''}"?`
        }
        description={
          statusTarget?.nextActive
            ? 'This unit of measurement will become available for selection on new materials.'
            : 'Deactivating this unit prevents selecting it on new materials while preserving historical records.'
        }
        confirmLabel={statusTarget?.nextActive ? 'Activate Unit' : 'Deactivate Unit'}
        confirmColor={statusTarget?.nextActive ? 'primary' : 'error'}
        isLoading={statusMutation.isPending}
        onCancel={() => setStatusTarget(null)}
        onConfirm={() => void handleConfirmStatusChange()}
      />
    </Stack>
  );
}

export default UnitsOfMeasurementPage;
