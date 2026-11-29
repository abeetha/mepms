import { useCallback, useMemo, useState } from 'react';
import {
  Box,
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
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import PersonAddOutlined from '@mui/icons-material/PersonAddOutlined';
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
import { useAllRolesQuery } from '../../roles/hooks/useRoles';
import { isElevatedRole, SUPER_ADMIN_ROLE_CODE } from '../../roles/types';
import { UserDetailDialog } from '../components/UserDetailDialog';
import { UserFormDialog } from '../components/UserFormDialog';
import {
  useCreateUserMutation,
  useUpdateUserMutation,
  useUpdateUserStatusMutation,
  useUsersListQuery,
} from '../hooks/useUsers';
import type { CreateUserPayload, UpdateUserPayload, UserRecord } from '../types';

type ActiveFilterValue = 'all' | 'active' | 'inactive';

export function UsersPage() {
  const { user: currentUser, hasPermission, hasRole } = useAuth();
  const { notifySuccess, notifyError } = useNotification();

  const canWrite = hasPermission(PERMISSIONS.USER_WRITE);
  const canReadRoles = hasPermission(PERMISSIONS.ROLE_READ);
  const isSuperAdmin = hasRole(SUPER_ADMIN_ROLE_CODE);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ActiveFilterValue>('all');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [sortBy, setSortBy] = useState<string>('createdAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  const [detailUserId, setDetailUserId] = useState<number | null>(null);
  const [formState, setFormState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    target: UserRecord | null;
  }>({ open: false, mode: 'create', target: null });
  const [statusTarget, setStatusTarget] = useState<{
    user: UserRecord;
    nextActive: boolean;
  } | null>(null);

  const activeFilterParam = useMemo<boolean | null>(() => {
    if (statusFilter === 'active') return true;
    if (statusFilter === 'inactive') return false;
    return null;
  }, [statusFilter]);

  const usersQuery = useUsersListQuery({
    search,
    active: activeFilterParam,
    page,
    size,
    sort: `${sortBy},${sortDirection}`,
  });

  const rolesQuery = useAllRolesQuery(canWrite && canReadRoles);

  const createMutation = useCreateUserMutation();
  const updateMutation = useUpdateUserMutation();
  const statusMutation = useUpdateUserStatusMutation();

  const elevatedRoleCodes = useMemo(() => {
    const codes = new Set<string>([SUPER_ADMIN_ROLE_CODE]);
    for (const role of rolesQuery.data?.content ?? []) {
      if (isElevatedRole(role)) {
        codes.add(role.code);
      }
    }
    return codes;
  }, [rolesQuery.data]);

  const isTargetElevated = useCallback(
    (target: UserRecord) => target.roles.some((code) => elevatedRoleCodes.has(code)),
    [elevatedRoleCodes],
  );

  const isSelfUser = useCallback(
    (target: UserRecord) =>
      currentUser !== null &&
      (currentUser.id === target.id ||
        currentUser.username.toLowerCase() === target.username.toLowerCase()),
    [currentUser],
  );

  const canModifyTarget = useCallback(
    (target: UserRecord) => isSuperAdmin || !isTargetElevated(target),
    [isSuperAdmin, isTargetElevated],
  );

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
    setPage(0);
  };

  const handleSortChange = (field: string, direction: SortDirection) => {
    setSortBy(field);
    setSortDirection(direction);
    setPage(0);
  };

  const handleCreateUser = async (payload: CreateUserPayload) => {
    const created = await createMutation.mutateAsync(payload);
    setFormState({ open: false, mode: 'create', target: null });
    notifySuccess(`User "${created.username}" created successfully.`);
  };

  const handleUpdateUser = async (id: number, payload: UpdateUserPayload) => {
    const updated = await updateMutation.mutateAsync({ id, payload });
    setFormState({ open: false, mode: 'edit', target: null });
    notifySuccess(`User "${updated.username}" updated successfully.`);
  };

  const handleConfirmStatusChange = async () => {
    if (!statusTarget || statusMutation.isPending) {
      return;
    }
    try {
      const updated = await statusMutation.mutateAsync({
        id: statusTarget.user.id,
        payload: { active: statusTarget.nextActive },
      });
      setStatusTarget(null);
      notifySuccess(
        updated.active
          ? `User "${updated.username}" has been activated.`
          : `User "${updated.username}" has been deactivated and active sessions revoked.`,
      );
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      notifyError(normalized.detail);
      setStatusTarget(null);
    }
  };

  const columns = useMemo<DataTableColumn<UserRecord>[]>(
    () => [
      {
        id: 'username',
        label: 'User',
        sortable: true,
        sortField: 'username',
        minWidth: 190,
        render: (row) => (
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {row.fullName}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              @{row.username}
            </Typography>
          </Box>
        ),
      },
      {
        id: 'email',
        label: 'Email',
        sortable: true,
        sortField: 'email',
        minWidth: 200,
        render: (row) => <Typography variant="body2">{row.email}</Typography>,
      },
      {
        id: 'roles',
        label: 'Roles',
        minWidth: 180,
        render: (row) => (
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5 }}>
            {row.roles.map((roleCode) => (
              <Chip
                key={roleCode}
                label={roleCode}
                size="small"
                color={roleCode === SUPER_ADMIN_ROLE_CODE ? 'warning' : 'primary'}
                variant="outlined"
              />
            ))}
          </Stack>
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
        width: canWrite ? 148 : 80,
        render: (row) => {
          const self = isSelfUser(row);
          const modifiable = canModifyTarget(row);
          const disableDeactivate = row.active && (self || !modifiable);
          const disableActivate = !row.active && !modifiable;

          const statusTooltip = row.active
            ? self
              ? 'You cannot deactivate your own account'
              : !modifiable
                ? 'Only SUPER_ADMIN may deactivate administrative accounts'
                : 'Deactivate user'
            : !modifiable
              ? 'Only SUPER_ADMIN may activate administrative accounts'
              : 'Activate user';

          return (
            <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
              <Tooltip title="View user details">
                <IconButton
                  size="small"
                  aria-label={`View details for ${row.username}`}
                  onClick={() => setDetailUserId(row.id)}
                >
                  <VisibilityOutlined fontSize="small" />
                </IconButton>
              </Tooltip>

              {canWrite && (
                <>
                  <Tooltip
                    title={
                      modifiable
                        ? 'Edit user'
                        : 'Only SUPER_ADMIN may edit administrative accounts'
                    }
                  >
                    <span>
                      <IconButton
                        size="small"
                        aria-label={`Edit ${row.username}`}
                        disabled={!modifiable}
                        onClick={() => setFormState({ open: true, mode: 'edit', target: row })}
                      >
                        <EditOutlined fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>

                  <Tooltip title={statusTooltip}>
                    <span>
                      <IconButton
                        size="small"
                        color={row.active ? 'error' : 'success'}
                        aria-label={
                          row.active ? `Deactivate ${row.username}` : `Activate ${row.username}`
                        }
                        disabled={
                          statusMutation.isPending ||
                          (row.active ? disableDeactivate : disableActivate)
                        }
                        onClick={() => setStatusTarget({ user: row, nextActive: !row.active })}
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
          );
        },
      },
    ],
    [canWrite, canModifyTarget, isSelfUser, statusMutation.isPending],
  );

  const hasFilters = search.trim().length > 0 || statusFilter !== 'all';

  return (
    <Stack spacing={3}>
      <PageHeader
        title="User Management"
        subtitle="Manage MEPMS user accounts, role assignments, and account activation status."
        actions={
          canWrite ? (
            <Button
              variant="contained"
              startIcon={<PersonAddOutlined fontSize="small" />}
              onClick={() => setFormState({ open: true, mode: 'create', target: null })}
            >
              Create User
            </Button>
          ) : undefined
        }
      />

      <DataTable
        columns={columns}
        rows={usersQuery.data?.content ?? []}
        rowKey={(row) => row.id}
        ariaLabel="Users table"
        isLoading={usersQuery.isPending}
        error={usersQuery.error}
        onRetry={() => void usersQuery.refetch()}
        sortBy={sortBy}
        sortDirection={sortDirection}
        onSortChange={handleSortChange}
        emptyState={{
          title: hasFilters ? 'No matching users' : 'No users found',
          description: hasFilters
            ? 'Try adjusting your search query or account status filter.'
            : 'Create your first ERP user account to grant system access.',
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
              label="Search users"
              placeholder="Search by username, email, or name..."
              sx={{ minWidth: { sm: 300 }, flexGrow: { sm: 1 }, maxWidth: { sm: 420 } }}
            />

            <FormControl size="small" sx={{ minWidth: 170 }}>
              <InputLabel id="user-status-filter-label">Status</InputLabel>
              <Select
                labelId="user-status-filter-label"
                id="user-status-filter"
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
          usersQuery.data
            ? {
                page: usersQuery.data.page,
                size: usersQuery.data.size,
                totalElements: usersQuery.data.totalElements,
                onPageChange: setPage,
                onSizeChange: (nextSize) => {
                  setSize(nextSize);
                  setPage(0);
                },
              }
            : undefined
        }
      />

      <UserDetailDialog
        open={detailUserId !== null}
        userId={detailUserId}
        canWrite={canWrite}
        canEditTarget={canModifyTarget}
        onClose={() => setDetailUserId(null)}
        onEdit={(target) => setFormState({ open: true, mode: 'edit', target })}
      />

      {canWrite && (
        <UserFormDialog
          open={formState.open}
          mode={formState.mode}
          initialUser={formState.target}
          availableRoles={rolesQuery.data?.content ?? []}
          rolesLoading={rolesQuery.isPending}
          rolesUnavailable={!canReadRoles || rolesQuery.isError}
          isCurrentUserSuperAdmin={isSuperAdmin}
          isSubmitting={createMutation.isPending || updateMutation.isPending}
          onClose={() => setFormState((prev) => ({ ...prev, open: false }))}
          onCreate={handleCreateUser}
          onUpdate={handleUpdateUser}
        />
      )}

      <ConfirmDialog
        open={statusTarget !== null}
        title={
          statusTarget?.nextActive
            ? `Activate user "${statusTarget.user.username}"?`
            : `Deactivate user "${statusTarget?.user.username ?? ''}"?`
        }
        description={
          statusTarget?.nextActive
            ? 'This user will regain the ability to sign in with their assigned roles.'
            : 'Deactivating this user immediately revokes all active refresh tokens and blocks new logins. Existing short-lived access tokens remain valid until expiration.'
        }
        confirmLabel={statusTarget?.nextActive ? 'Activate User' : 'Deactivate User'}
        confirmColor={statusTarget?.nextActive ? 'primary' : 'error'}
        isLoading={statusMutation.isPending}
        onCancel={() => setStatusTarget(null)}
        onConfirm={() => void handleConfirmStatusChange()}
      />
    </Stack>
  );
}

export default UsersPage;
