import { Fragment, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Card,
  Chip,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import CheckCircle from '@mui/icons-material/CheckCircle';
import Remove from '@mui/icons-material/Remove';
import ShieldOutlined from '@mui/icons-material/ShieldOutlined';
import { EmptyState } from '../../../shared/components/ui/EmptyState';
import { ErrorState } from '../../../shared/components/ui/ErrorState';
import { LoadingSkeleton } from '../../../shared/components/ui/LoadingSkeleton';
import { SearchInput } from '../../../shared/components/ui/SearchInput';
import { useAllRolesQuery, usePermissionsQuery } from '../hooks/useRoles';
import {
  CRITICAL_SUPER_ADMIN_PERMISSIONS,
  isSuperAdminRoleCode,
  type PermissionRecord,
} from '../types';

export function PermissionMatrixOverview() {
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Fetch full catalog once for module dropdown options
  const catalogQuery = usePermissionsQuery({ page: 0, size: 100, sort: 'module,asc' });

  // Server-side filtered permissions query
  const filteredPermissionsQuery = usePermissionsQuery({
    module: moduleFilter === 'ALL' ? undefined : moduleFilter,
    search: search.trim() || undefined,
    page: 0,
    size: 100,
    sort: 'module,asc',
  });

  const rolesQuery = useAllRolesQuery();

  const modules = useMemo(() => {
    const unique = new Set<string>();
    for (const perm of catalogQuery.data?.content ?? []) {
      unique.add(perm.module);
    }
    return Array.from(unique).sort();
  }, [catalogQuery.data]);

  const groupedPermissions = useMemo(() => {
    const map = new Map<string, PermissionRecord[]>();
    for (const perm of filteredPermissionsQuery.data?.content ?? []) {
      const list = map.get(perm.module) ?? [];
      list.push(perm);
      map.set(perm.module, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredPermissionsQuery.data]);

  const roles = rolesQuery.data?.content ?? [];
  const isLoading = filteredPermissionsQuery.isPending || rolesQuery.isPending;
  const error = filteredPermissionsQuery.error ?? rolesQuery.error;

  return (
    <Stack spacing={2}>
      <Alert severity="info">
        This read-only Permission Matrix compares the system permission catalog against every
        configured role. Permission codes are managed exclusively through database migrations.
      </Alert>

      <Card>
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
            onChange={setSearch}
            label="Search permissions"
            placeholder="Search permission code or description..."
            sx={{ minWidth: { sm: 280 }, flexGrow: { sm: 1 }, maxWidth: { sm: 420 } }}
          />
          <FormControl size="small" sx={{ minWidth: 190 }}>
            <InputLabel id="matrix-module-filter-label">Module</InputLabel>
            <Select
              labelId="matrix-module-filter-label"
              id="matrix-module-filter"
              value={moduleFilter}
              label="Module"
              onChange={(event) => setModuleFilter(event.target.value)}
            >
              <MenuItem value="ALL">All Modules</MenuItem>
              {modules.map((mod) => (
                <MenuItem key={mod} value={mod}>
                  {mod}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>

        {isLoading ? (
          <LoadingSkeleton variant="table" rows={6} columns={5} />
        ) : error ? (
          <ErrorState
            error={error}
            onRetry={() => {
              void filteredPermissionsQuery.refetch();
              void rolesQuery.refetch();
            }}
          />
        ) : groupedPermissions.length === 0 ? (
          <EmptyState
            title="No permissions match the current filter"
            description="Try selecting a different module or clearing the search filter."
          />
        ) : (
          <TableContainer sx={{ maxHeight: 620 }}>
            <Table stickyHeader size="small" aria-label="Role permission matrix">
              <TableHead>
                <TableRow>
                  <TableCell
                    sx={{
                      minWidth: 260,
                      fontWeight: 700,
                      bgcolor: 'grey.50',
                      position: 'sticky',
                      left: 0,
                      zIndex: 3,
                    }}
                  >
                    Permission
                  </TableCell>
                  {roles.map((role) => (
                    <TableCell
                      key={role.id}
                      align="center"
                      sx={{ minWidth: 130, fontWeight: 700, bgcolor: 'grey.50', whiteSpace: 'nowrap' }}
                    >
                      <Stack spacing={0.25} sx={{ alignItems: 'center' }}>
                        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                          {isSuperAdminRoleCode(role.code) && (
                            <ShieldOutlined fontSize="inherit" color="warning" />
                          )}
                          <Typography variant="caption" sx={{ fontWeight: 700 }}>
                            {role.code}
                          </Typography>
                        </Stack>
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: 11 }}>
                          {role.permissions.length} perms
                        </Typography>
                      </Stack>
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {groupedPermissions.map(([moduleName, perms]) => (
                  <Fragment key={moduleName}>
                    <TableRow sx={{ bgcolor: 'action.hover' }}>
                      <TableCell
                        colSpan={roles.length + 1}
                        sx={{ fontWeight: 700, fontSize: 11.5, letterSpacing: '0.05em', py: 0.75 }}
                      >
                        MODULE: {moduleName} ({perms.length})
                      </TableCell>
                    </TableRow>
                    {perms.map((perm) => {
                      const isCritical = CRITICAL_SUPER_ADMIN_PERMISSIONS.includes(perm.code);
                      return (
                        <TableRow key={perm.id} hover>
                          <TableCell
                            sx={{
                              position: 'sticky',
                              left: 0,
                              bgcolor: 'background.paper',
                              zIndex: 1,
                              borderRight: '1px solid',
                              borderColor: 'divider',
                            }}
                          >
                            <Box>
                              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                                <Typography variant="body2" sx={{ fontWeight: 600, fontSize: 13 }}>
                                  {perm.code}
                                </Typography>
                                {isCritical && (
                                  <Chip label="Critical" size="small" color="warning" variant="outlined" />
                                )}
                              </Stack>
                              {perm.description && (
                                <Typography variant="caption" color="text.secondary">
                                  {perm.description}
                                </Typography>
                              )}
                            </Box>
                          </TableCell>
                          {roles.map((role) => {
                            const granted = role.permissions.includes(perm.code);
                            return (
                              <TableCell key={`${role.id}-${perm.code}`} align="center">
                                {granted ? (
                                  <Tooltip title={`${role.code} has ${perm.code}`}>
                                    <CheckCircle
                                      fontSize="small"
                                      color="success"
                                      aria-label={`${role.code} granted ${perm.code}`}
                                    />
                                  </Tooltip>
                                ) : (
                                  <Remove
                                    fontSize="small"
                                    sx={{ color: 'text.disabled', opacity: 0.45 }}
                                    aria-label={`${role.code} not granted ${perm.code}`}
                                  />
                                )}
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      );
                    })}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>
    </Stack>
  );
}
