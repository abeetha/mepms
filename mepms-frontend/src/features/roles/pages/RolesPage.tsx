import { useCallback, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  IconButton,
  Stack,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import EditOutlined from '@mui/icons-material/EditOutlined';
import ShieldOutlined from '@mui/icons-material/ShieldOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { useNotification } from '../../../shared/components/notifications/useNotification';
import {
  DataTable,
  type DataTableColumn,
  type SortDirection,
} from '../../../shared/components/ui/DataTable';
import { PageHeader } from '../../../shared/components/ui/PageHeader';
import { SearchInput } from '../../../shared/components/ui/SearchInput';
import { PERMISSIONS } from '../../auth/permissions';
import { useAuth } from '../../auth/useAuth';
import { PermissionMatrixOverview } from '../components/PermissionMatrixOverview';
import { RoleDetailDialog } from '../components/RoleDetailDialog';
import { RoleFormDialog } from '../components/RoleFormDialog';
import {
  useCreateRoleMutation,
  usePermissionsQuery,
  useRolesListQuery,
  useUpdateRoleMutation,
} from '../hooks/useRoles';
import {
  isElevatedRole,
  isSuperAdminRoleCode,
  SUPER_ADMIN_ROLE_CODE,
  type CreateRolePayload,
  type RoleRecord,
  type UpdateRolePayload,
} from '../types';

export function RolesPage() {
  const { hasPermission, hasRole } = useAuth();
  const { notifySuccess } = useNotification();

  const canWrite = hasPermission(PERMISSIONS.ROLE_WRITE);
  const isSuperAdmin = hasRole(SUPER_ADMIN_ROLE_CODE);

  const [activeTab, setActiveTab] = useState<'roles' | 'matrix'>('roles');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [sortBy, setSortBy] = useState<string>('code');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const [detailRoleId, setDetailRoleId] = useState<number | null>(null);
  const [formState, setFormState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    target: RoleRecord | null;
  }>({ open: false, mode: 'create', target: null });

  const rolesQuery = useRolesListQuery({
    search,
    page,
    size,
    sort: `${sortBy},${sortDirection}`,
  });

  const permissionsCatalogQuery = usePermissionsQuery({
    page: 0,
    size: 100,
    sort: 'module,asc',
  });

  const createMutation = useCreateRoleMutation();
  const updateMutation = useUpdateRoleMutation();

  const canModifyRole = useCallback(
    (role: RoleRecord) => isSuperAdmin || !isElevatedRole(role),
    [isSuperAdmin],
  );

  const handleSearchChange = useCallback((nextValue: string) => {
    setSearch(nextValue);
    setPage(0);
  }, []);

  const handleSortChange = (field: string, direction: SortDirection) => {
    setSortBy(field);
    setSortDirection(direction);
    setPage(0);
  };

  const handleCreateRole = async (payload: CreateRolePayload) => {
    const created = await createMutation.mutateAsync(payload);
    setFormState({ open: false, mode: 'create', target: null });
    notifySuccess(`Role "${created.code}" created successfully.`);
  };

  const handleUpdateRole = async (id: number, payload: UpdateRolePayload) => {
    const updated = await updateMutation.mutateAsync({ id, payload });
    setFormState({ open: false, mode: 'edit', target: null });
    notifySuccess(`Role "${updated.code}" updated successfully.`);
  };

  const columns = useMemo<DataTableColumn<RoleRecord>[]>(
    () => [
      {
        id: 'code',
        label: 'Role',
        sortable: true,
        sortField: 'code',
        minWidth: 210,
        render: (row) => (
          <Box>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {row.name}
              </Typography>
              {isSuperAdminRoleCode(row.code) && (
                <Chip
                  icon={<ShieldOutlined fontSize="small" />}
                  label="Protected"
                  size="small"
                  color="warning"
                  variant="outlined"
                />
              )}
            </Stack>
            <Typography variant="caption" color="text.secondary">
              {row.code}
            </Typography>
          </Box>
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
        id: 'permissions',
        label: 'Permissions',
        minWidth: 220,
        render: (row) => {
          const preview = row.permissions.slice(0, 3);
          const remaining = row.permissions.length - preview.length;
          return (
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5, alignItems: 'center' }}>
              {preview.map((permCode) => (
                <Chip key={permCode} label={permCode} size="small" variant="outlined" />
              ))}
              {remaining > 0 && (
                <Chip
                  label={`+${remaining} more`}
                  size="small"
                  color="primary"
                  variant="outlined"
                />
              )}
              {row.permissions.length === 0 && (
                <Typography variant="caption" color="text.secondary">
                  None
                </Typography>
              )}
            </Stack>
          );
        },
      },
      {
        id: 'actions',
        label: 'Actions',
        align: 'right',
        width: canWrite ? 112 : 72,
        render: (row) => {
          const modifiable = canModifyRole(row);
          const editTooltip = modifiable
            ? 'Edit role'
            : isSuperAdminRoleCode(row.code)
              ? 'Only SUPER_ADMIN may modify the SUPER_ADMIN role'
              : 'Only SUPER_ADMIN may modify elevated administrative roles';

          return (
            <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
              <Tooltip title="View role details">
                <IconButton
                  size="small"
                  aria-label={`View details for ${row.code}`}
                  onClick={() => setDetailRoleId(row.id)}
                >
                  <VisibilityOutlined fontSize="small" />
                </IconButton>
              </Tooltip>

              {canWrite && (
                <Tooltip title={editTooltip}>
                  <span>
                    <IconButton
                      size="small"
                      aria-label={`Edit ${row.code}`}
                      disabled={!modifiable}
                      onClick={() => setFormState({ open: true, mode: 'edit', target: row })}
                    >
                      <EditOutlined fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              )}
            </Stack>
          );
        },
      },
    ],
    [canWrite, canModifyRole],
  );

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Roles & Permissions"
        subtitle="Manage RBAC roles and inspect permission assignments across the read-only catalog."
        actions={
          canWrite ? (
            <Button
              variant="contained"
              startIcon={<Add fontSize="small" />}
              onClick={() => setFormState({ open: true, mode: 'create', target: null })}
            >
              Create Role
            </Button>
          ) : undefined
        }
      />

      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs
          value={activeTab}
          onChange={(_, nextTab: 'roles' | 'matrix') => setActiveTab(nextTab)}
          aria-label="Role management views"
        >
          <Tab label="Roles" value="roles" />
          <Tab label="Permission Matrix" value="matrix" />
        </Tabs>
      </Box>

      {activeTab === 'roles' ? (
        <DataTable
          columns={columns}
          rows={rolesQuery.data?.content ?? []}
          rowKey={(row) => row.id}
          ariaLabel="Roles table"
          isLoading={rolesQuery.isPending}
          error={rolesQuery.error}
          onRetry={() => void rolesQuery.refetch()}
          sortBy={sortBy}
          sortDirection={sortDirection}
          onSortChange={handleSortChange}
          emptyState={{
            title: search.trim() ? 'No matching roles' : 'No roles found',
            description: search.trim()
              ? 'Try clearing or broadening your search query.'
              : 'Create a custom RBAC role to assign granular permissions.',
            action: search.trim() ? (
              <Button variant="outlined" size="small" onClick={() => handleSearchChange('')}>
                Clear Search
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
                label="Search roles"
                placeholder="Search by role code, name, or description..."
                sx={{ minWidth: { sm: 300 }, flexGrow: { sm: 1 }, maxWidth: { sm: 420 } }}
              />
            </Stack>
          }
          pagination={
            rolesQuery.data
              ? {
                  page: rolesQuery.data.page,
                  size: rolesQuery.data.size,
                  totalElements: rolesQuery.data.totalElements,
                  onPageChange: setPage,
                  onSizeChange: (nextSize) => {
                    setSize(nextSize);
                    setPage(0);
                  },
                }
              : undefined
          }
        />
      ) : (
        <PermissionMatrixOverview />
      )}

      <RoleDetailDialog
        open={detailRoleId !== null}
        roleId={detailRoleId}
        permissionsCatalog={permissionsCatalogQuery.data?.content ?? []}
        canWrite={canWrite}
        canEditTarget={canModifyRole}
        onClose={() => setDetailRoleId(null)}
        onEdit={(target) => setFormState({ open: true, mode: 'edit', target })}
      />

      {canWrite && (
        <RoleFormDialog
          open={formState.open}
          mode={formState.mode}
          initialRole={formState.target}
          permissionsCatalog={permissionsCatalogQuery.data?.content ?? []}
          permissionsLoading={permissionsCatalogQuery.isPending}
          isCurrentUserSuperAdmin={isSuperAdmin}
          isSubmitting={createMutation.isPending || updateMutation.isPending}
          onClose={() => setFormState((prev) => ({ ...prev, open: false }))}
          onCreate={handleCreateRole}
          onUpdate={handleUpdateRole}
        />
      )}
    </Stack>
  );
}

export default RolesPage;
