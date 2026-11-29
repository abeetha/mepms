import { useCallback, useMemo, useState } from 'react';
import {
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
import { StatusChip, type StatusTone } from '../../../shared/components/ui/StatusChip';
import { formatDateTime } from '../../../shared/utils/formatters';
import { PERMISSIONS } from '../../auth/permissions';
import { useAuth } from '../../auth/useAuth';
import { MaterialCategoryDetailDialog } from '../components/MaterialCategoryDetailDialog';
import { MaterialCategoryFormDialog } from '../components/MaterialCategoryFormDialog';
import {
  useCreateMaterialCategoryMutation,
  useMaterialCategoriesListQuery,
  useUpdateMaterialCategoryMutation,
  useUpdateMaterialCategoryStatusMutation,
} from '../hooks/useMaterialCategories';
import {
  MATERIAL_TYPES,
  type ActiveFilterValue,
  type CreateMaterialCategoryPayload,
  type MaterialCategoryRecord,
  type MaterialType,
  type UpdateMaterialCategoryPayload,
} from '../types';

type MaterialTypeFilterValue = 'ALL' | MaterialType;

function toneForMaterialType(type: MaterialType): StatusTone {
  switch (type) {
    case 'FABRIC':
      return 'primary';
    case 'TRIM':
      return 'info';
    case 'PACKAGING':
      return 'warning';
    default:
      return 'default';
  }
}

export function MaterialCategoriesPage() {
  const { hasPermission } = useAuth();
  const { notifySuccess, notifyError } = useNotification();

  const canWrite = hasPermission(PERMISSIONS.MASTER_DATA_WRITE);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<MaterialTypeFilterValue>('ALL');
  const [statusFilter, setStatusFilter] = useState<ActiveFilterValue>('all');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [sortBy, setSortBy] = useState<string | undefined>(undefined);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const [detailId, setDetailId] = useState<number | null>(null);
  const [formState, setFormState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    target: MaterialCategoryRecord | null;
  }>({ open: false, mode: 'create', target: null });
  const [statusTarget, setStatusTarget] = useState<{
    record: MaterialCategoryRecord;
    nextActive: boolean;
  } | null>(null);

  const activeFilterParam = useMemo<boolean | null>(() => {
    if (statusFilter === 'active') return true;
    if (statusFilter === 'inactive') return false;
    return null;
  }, [statusFilter]);

  const listQuery = useMaterialCategoriesListQuery({
    search,
    materialType: typeFilter === 'ALL' ? '' : typeFilter,
    active: activeFilterParam,
    page,
    size,
    sort: sortBy ? `${sortBy},${sortDirection}` : undefined,
  });

  const createMutation = useCreateMaterialCategoryMutation();
  const updateMutation = useUpdateMaterialCategoryMutation();
  const statusMutation = useUpdateMaterialCategoryStatusMutation();

  const handleSearchChange = useCallback((nextValue: string) => {
    setSearch(nextValue);
    setPage(0);
  }, []);

  const handleTypeFilterChange = (nextValue: MaterialTypeFilterValue) => {
    setTypeFilter(nextValue);
    setPage(0);
  };

  const handleStatusFilterChange = (nextValue: ActiveFilterValue) => {
    setStatusFilter(nextValue);
    setPage(0);
  };

  const handleResetFilters = () => {
    setSearch('');
    setTypeFilter('ALL');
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

  const handleCreate = async (payload: CreateMaterialCategoryPayload) => {
    const created = await createMutation.mutateAsync(payload);
    setFormState({ open: false, mode: 'create', target: null });
    notifySuccess(`Material category "${created.code}" created successfully.`);
  };

  const handleUpdate = async (id: number, payload: UpdateMaterialCategoryPayload) => {
    const updated = await updateMutation.mutateAsync({ id, payload });
    setFormState({ open: false, mode: 'edit', target: null });
    notifySuccess(`Material category "${updated.code}" updated successfully.`);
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
          ? `Material category "${updated.code}" has been activated.`
          : `Material category "${updated.code}" has been deactivated.`,
      );
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      notifyError(normalized.detail);
      setStatusTarget(null);
    }
  };

  const columns = useMemo<DataTableColumn<MaterialCategoryRecord>[]>(
    () => [
      {
        id: 'code',
        label: 'Code',
        sortable: true,
        sortField: 'code',
        minWidth: 140,
        render: (row) => (
          <Typography variant="body2" sx={{ fontWeight: 700, fontFamily: 'monospace' }}>
            {row.code}
          </Typography>
        ),
      },
      {
        id: 'name',
        label: 'Category Name',
        sortable: true,
        sortField: 'name',
        minWidth: 190,
        render: (row) => (
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {row.name}
          </Typography>
        ),
      },
      {
        id: 'materialType',
        label: 'Material Type',
        sortable: true,
        sortField: 'materialType',
        width: 145,
        render: (row) => (
          <StatusChip label={row.materialType} tone={toneForMaterialType(row.materialType)} />
        ),
      },
      {
        id: 'description',
        label: 'Description',
        minWidth: 220,
        render: (row) => (
          <Typography variant="body2" color="text.secondary">
            {row.description || '—'}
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
            <Tooltip title="View category details">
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
                <Tooltip title="Edit category">
                  <IconButton
                    size="small"
                    aria-label={`Edit ${row.code}`}
                    onClick={() => setFormState({ open: true, mode: 'edit', target: row })}
                  >
                    <EditOutlined fontSize="small" />
                  </IconButton>
                </Tooltip>

                <Tooltip title={row.active ? 'Deactivate category' : 'Activate category'}>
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
    search.trim().length > 0 || typeFilter !== 'ALL' || statusFilter !== 'all';

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Material Categories"
        subtitle="Organize raw materials across fabric, trim, packaging, and other manufacturing groups."
        actions={
          canWrite ? (
            <Button
              variant="contained"
              startIcon={<AddOutlined fontSize="small" />}
              onClick={() => setFormState({ open: true, mode: 'create', target: null })}
            >
              Create Category
            </Button>
          ) : undefined
        }
      />

      <DataTable
        columns={columns}
        rows={listQuery.data?.content ?? []}
        rowKey={(row) => row.id}
        ariaLabel="Material categories table"
        isLoading={listQuery.isPending}
        error={listQuery.error}
        onRetry={() => void listQuery.refetch()}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortChange={handleSortChange}
        emptyState={{
          title: hasFilters ? 'No matching material categories' : 'No material categories found',
          description: hasFilters
            ? 'Try adjusting your search query, material type filter, or status filter.'
            : 'Create your first material category to organize fabrics, trims, and packaging.',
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
              label="Search material categories"
              placeholder="Search by code, name, or description..."
              sx={{ minWidth: { md: 280 }, flexGrow: { md: 1 }, maxWidth: { md: 400 } }}
            />

            <FormControl size="small" sx={{ minWidth: 170 }}>
              <InputLabel id="material-type-filter-label">Material Type</InputLabel>
              <Select
                labelId="material-type-filter-label"
                id="material-type-filter"
                value={typeFilter}
                label="Material Type"
                onChange={(event) =>
                  handleTypeFilterChange(event.target.value as MaterialTypeFilterValue)
                }
              >
                <MenuItem value="ALL">All Types</MenuItem>
                {MATERIAL_TYPES.map((type) => (
                  <MenuItem key={type} value={type}>
                    {type}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 160 }}>
              <InputLabel id="material-category-status-filter-label">Status</InputLabel>
              <Select
                labelId="material-category-status-filter-label"
                id="material-category-status-filter"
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

      <MaterialCategoryDetailDialog
        open={detailId !== null}
        categoryId={detailId}
        canWrite={canWrite}
        onClose={() => setDetailId(null)}
        onEdit={(target) => setFormState({ open: true, mode: 'edit', target })}
      />

      {canWrite && (
        <MaterialCategoryFormDialog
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
            ? `Activate material category "${statusTarget.record.code}"?`
            : `Deactivate material category "${statusTarget?.record.code ?? ''}"?`
        }
        description={
          statusTarget?.nextActive
            ? 'This material category will become available for selection on new materials.'
            : 'Deactivating this material category prevents assigning it to new materials while preserving historical records.'
        }
        confirmLabel={statusTarget?.nextActive ? 'Activate Category' : 'Deactivate Category'}
        confirmColor={statusTarget?.nextActive ? 'primary' : 'error'}
        isLoading={statusMutation.isPending}
        onCancel={() => setStatusTarget(null)}
        onConfirm={() => void handleConfirmStatusChange()}
      />
    </Stack>
  );
}

export default MaterialCategoriesPage;
