import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Divider,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Typography,
} from '@mui/material';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { EmptyState } from '../../../shared/components/ui/EmptyState';
import { LoadingSkeleton } from '../../../shared/components/ui/LoadingSkeleton';
import { SearchInput } from '../../../shared/components/ui/SearchInput';
import {
  CRITICAL_SUPER_ADMIN_PERMISSIONS,
  ELEVATED_ADMIN_PERMISSIONS,
  type PermissionRecord,
} from '../types';

export interface PermissionMatrixSelectorProps {
  permissions: readonly PermissionRecord[];
  selectedCodes: readonly string[];
  onChange: (nextCodes: string[]) => void;
  isLoading?: boolean;
  disabled?: boolean;
  isSuperAdminRole?: boolean;
  isCurrentUserSuperAdmin?: boolean;
}

export function PermissionMatrixSelector({
  permissions,
  selectedCodes,
  onChange,
  isLoading = false,
  disabled = false,
  isSuperAdminRole = false,
  isCurrentUserSuperAdmin = false,
}: PermissionMatrixSelectorProps) {
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');

  const modules = useMemo(() => {
    const unique = new Set<string>();
    for (const perm of permissions) {
      unique.add(perm.module);
    }
    return Array.from(unique).sort();
  }, [permissions]);

  const grouped = useMemo(() => {
    const query = search.trim().toLowerCase();
    const map = new Map<string, PermissionRecord[]>();

    for (const perm of permissions) {
      if (moduleFilter !== 'ALL' && perm.module !== moduleFilter) {
        continue;
      }
      if (
        query.length > 0 &&
        !perm.code.toLowerCase().includes(query) &&
        !perm.module.toLowerCase().includes(query) &&
        !(perm.description ?? '').toLowerCase().includes(query)
      ) {
        continue;
      }
      const list = map.get(perm.module) ?? [];
      list.push(perm);
      map.set(perm.module, list);
    }

    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [permissions, search, moduleFilter]);

  const isCriticalLocked = (code: string) =>
    isSuperAdminRole && CRITICAL_SUPER_ADMIN_PERMISSIONS.includes(code);

  const isElevatedLocked = (code: string) =>
    !isCurrentUserSuperAdmin && ELEVATED_ADMIN_PERMISSIONS.includes(code);

  const isLocked = (code: string) => isCriticalLocked(code) || isElevatedLocked(code);

  const handleToggle = (code: string) => {
    if (disabled || isLocked(code)) {
      return;
    }
    if (selectedCodes.includes(code)) {
      onChange(selectedCodes.filter((existing) => existing !== code));
    } else {
      onChange([...selectedCodes, code].sort());
    }
  };

  const handleToggleModule = (modulePermissions: readonly PermissionRecord[], selectAll: boolean) => {
    if (disabled) {
      return;
    }
    const next = new Set(selectedCodes);
    for (const perm of modulePermissions) {
      if (isLocked(perm.code)) {
        continue;
      }
      if (selectAll) {
        next.add(perm.code);
      } else {
        next.delete(perm.code);
      }
    }
    onChange(Array.from(next).sort());
  };

  if (isLoading) {
    return <LoadingSkeleton variant="cards" rows={3} />;
  }

  return (
    <Stack spacing={1.75}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{ alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between' }}
      >
        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
          Permissions ({selectedCodes.length} selected)
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Permissions are selected from the read-only system catalog.
        </Typography>
      </Stack>

      {isSuperAdminRole && (
        <Alert severity="info" icon={<LockOutlined fontSize="small" />}>
          Critical administrative permissions ({CRITICAL_SUPER_ADMIN_PERMISSIONS.join(', ')}) are
          protected and cannot be removed from SUPER_ADMIN.
        </Alert>
      )}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Filter permissions..."
          label="Search permissions"
          debounceMs={100}
          sx={{ flexGrow: 1 }}
        />
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel id="role-form-module-filter-label">Module</InputLabel>
          <Select
            labelId="role-form-module-filter-label"
            id="role-form-module-filter"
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

      {grouped.length === 0 ? (
        <EmptyState
          title="No matching permissions"
          description="Adjust your permission search or module filter."
        />
      ) : (
        <Stack spacing={1.5} sx={{ maxHeight: 340, overflowY: 'auto', pr: 0.5 }}>
          {grouped.map(([moduleName, modulePerms]) => {
            const toggleable = modulePerms.filter((perm) => !isLocked(perm.code));
            const allToggleableSelected =
              toggleable.length > 0 &&
              toggleable.every((perm) => selectedCodes.includes(perm.code));

            return (
              <Paper
                key={moduleName}
                variant="outlined"
                sx={{ p: 1.5, borderRadius: 1.5 }}
              >
                <Stack
                  direction="row"
                  sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}
                >
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: '0.04em' }}>
                      {moduleName}
                    </Typography>
                    <Chip
                      label={`${modulePerms.filter((p) => selectedCodes.includes(p.code)).length}/${modulePerms.length}`}
                      size="small"
                      variant="outlined"
                    />
                  </Stack>

                  {toggleable.length > 0 && !disabled && (
                    <Button
                      size="small"
                      onClick={() => handleToggleModule(modulePerms, !allToggleableSelected)}
                    >
                      {allToggleableSelected ? 'Clear Module' : 'Select All'}
                    </Button>
                  )}
                </Stack>
                <Divider sx={{ mb: 1 }} />
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                    gap: 0.75,
                  }}
                >
                  {modulePerms.map((perm) => {
                    const critical = isCriticalLocked(perm.code);
                    const elevated = isElevatedLocked(perm.code);
                    const checked = selectedCodes.includes(perm.code) || critical;

                    return (
                      <FormControlLabel
                        key={perm.code}
                        sx={{ alignItems: 'flex-start', m: 0 }}
                        control={
                          <Checkbox
                            size="small"
                            checked={checked}
                            disabled={disabled || critical || elevated}
                            onChange={() => handleToggle(perm.code)}
                            sx={{ py: 0.25 }}
                          />
                        }
                        label={
                          <Box sx={{ pt: 0.2 }}>
                            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                              <Typography variant="body2" sx={{ fontWeight: 600, fontSize: 13 }}>
                                {perm.code}
                              </Typography>
                              {critical && (
                                <Chip label="Critical" size="small" color="warning" variant="outlined" />
                              )}
                              {elevated && (
                                <Chip
                                  label="SUPER_ADMIN only"
                                  size="small"
                                  color="warning"
                                  variant="outlined"
                                />
                              )}
                            </Stack>
                            {perm.description && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                {perm.description}
                              </Typography>
                            )}
                          </Box>
                        }
                      />
                    );
                  })}
                </Box>
              </Paper>
            );
          })}
        </Stack>
      )}
    </Stack>
  );
}
