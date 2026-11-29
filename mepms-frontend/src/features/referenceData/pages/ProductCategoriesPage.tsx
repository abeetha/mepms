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
import { StatusChip } from '../../../shared/components/ui/StatusChip';
import { formatDateTime } from '../../../shared/utils/formatters';
import { PERMISSIONS } from '../../auth/permissions';
import { useAuth } from '../../auth/useAuth';
import { ProductCategoryDetailDialog } from '../components/ProductCategoryDetailDialog';
import { ProductCategoryFormDialog } from '../components/ProductCategoryFormDialog';
import {
  useCreateProductCategoryMutation,
  useProductCategoriesListQuery,
  useUpdateProductCategoryMutation,
  useUpdateProductCategoryStatusMutation,
} from '../hooks/useProductCategories';
import type {
  ActiveFilterValue,
  CreateProductCategoryPayload,
  ProductCategoryRecord,
  UpdateProductCategoryPayload,
} from '../types';

export function ProductCategoriesPage() {
  const { hasPermission } = useAuth();
  const { notifySuccess, notifyError } = useNotification();

  const canWrite = hasPermission(PERMISSIONS.MASTER_DATA_WRITE);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ActiveFilterValue>('all');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [sortBy, setSortBy] = useState<string | undefined>(undefined);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const [detailId, setDetailId] = useState<number | null>(null);
  const [formState, setFormState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    target: ProductCategoryRecord | null;
  }>({ open: false, mode: 'create', target: null });
  const [statusTarget, setStatusTarget] = useState<{
    record: ProductCategoryRecord;
    nextActive: boolean;
  } | null>(null);

  const activeFilterParam = useMemo<boolean | null>(() => {
    if (statusFilter === 'active') return true;
    if (statusFilter === 'inactive') return false;
    return null;
  }, [statusFilter]);

  const listQuery = useProductCategoriesListQuery({
    search,
    active: activeFilterParam,
    page,
    size,
    sort: sortBy ? `${sortBy},${sortDirection}` : undefined,
  });

  const createMutation = useCreateProductCategoryMutation();
  const updateMutation = useUpdateProductCategoryMutation();
  const statusMutation = useUpdateProductCategoryStatusMutation();

  const handleSearchChange = useCallback((nextValue: string) => {
    setSearch(nextValue);
    setPage(0);
  }, []);

  const handleStatusFilterChange = (nextValue: ActiveFilterValue) => {
    setStatusFilter(nextValue);
    setPage(0);
  };

  const handleResetFilters = () => {
    setSearch('');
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

  const handleCreate = async (payload: CreateProductCategoryPayload) => {
    const created = await createMutation.mutateAsync(payload);
    setFormState({ open: false, mode: 'create', target: null });
    notifySuccess(`Product category "${created.code}" created successfully.`);
  };

  const handleUpdate = async (id: number, payload: UpdateProductCategoryPayload) => {
    const updated = await updateMutation.mutateAsync({ id, payload });
    setFormState({ open: false, mode: 'edit', target: null });
    notifySuccess(`Product category "${updated.code}" updated successfully.`);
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
          ? `Product category "${updated.code}" has been activated.`
          : `Product category "${updated.code}" has been deactivated.`,
      );
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      notifyError(normalized.detail);
      setStatusTarget(null);
    }
  };

  const columns = useMemo<DataTableColumn<ProductCategoryRecord>[]>(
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
        id: 'description',
        label: 'Description',
        minWidth: 240,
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

  const hasFilters = search.trim().length > 0 || statusFilter !== 'all';

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Product Categories"
        subtitle="Maintain standardized garment categories for style classification and reporting."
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
        ariaLabel="Product categories table"
        isLoading={listQuery.isPending}
        error={listQuery.error}
        onRetry={() => void listQuery.refetch()}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortChange={handleSortChange}
        emptyState={{
          title: hasFilters ? 'No matching product categories' : 'No product categories found',
          description: hasFilters
            ? 'Try adjusting your search query or status filter.'
            : 'Create your first garment product category to classify styles.',
          action: hasFilters ? (
            <Button variant="outlined" size="small" onClick={handleResetFilters}>
              Clear Filters
            </Button>
          ) : undefined,
        }}
        toolbar={
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={2}
            sx={{
              p: 2,
              borderBottom: '1px solid',
              borderColor: 'divider',
              alignItems: { xs: 'stretch', sm: 'center' },
            }}
          >
            <SearchInput
              value={search}
              onChange={handleSearchChange}
              label="Search product categories"
              placeholder="Search by code, name, or description..."
              sx={{ minWidth: { sm: 280 }, flexGrow: { sm: 1 }, maxWidth: { sm: 420 } }}
            />

            <FormControl size="small" sx={{ minWidth: 160 }}>
              <InputLabel id="product-category-status-filter-label">Status</InputLabel>
              <Select
                labelId="product-category-status-filter-label"
                id="product-category-status-filter"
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

      <ProductCategoryDetailDialog
        open={detailId !== null}
        categoryId={detailId}
        canWrite={canWrite}
        onClose={() => setDetailId(null)}
        onEdit={(target) => setFormState({ open: true, mode: 'edit', target })}
      />

      {canWrite && (
        <ProductCategoryFormDialog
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
            ? `Activate product category "${statusTarget.record.code}"?`
            : `Deactivate product category "${statusTarget?.record.code ?? ''}"?`
        }
        description={
          statusTarget?.nextActive
            ? 'This product category will become available for selection on new garment styles.'
            : 'Deactivating this product category prevents assigning it to new styles while preserving historical records.'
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

export default ProductCategoriesPage;
