import { useMemo } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import Close from '@mui/icons-material/Close';
import EditOutlined from '@mui/icons-material/EditOutlined';
import ShieldOutlined from '@mui/icons-material/ShieldOutlined';
import { ErrorState } from '../../../shared/components/ui/ErrorState';
import { LoadingSkeleton } from '../../../shared/components/ui/LoadingSkeleton';
import { useRoleDetailQuery } from '../hooks/useRoles';
import {
  isSuperAdminRoleCode,
  type PermissionRecord,
  type RoleRecord,
} from '../types';

export interface RoleDetailDialogProps {
  open: boolean;
  roleId: number | null;
  permissionsCatalog: readonly PermissionRecord[];
  canWrite: boolean;
  canEditTarget: (role: RoleRecord) => boolean;
  onClose: () => void;
  onEdit: (role: RoleRecord) => void;
}

export function RoleDetailDialog({
  open,
  roleId,
  permissionsCatalog,
  canWrite,
  canEditTarget,
  onClose,
  onEdit,
}: RoleDetailDialogProps) {
  const { data: role, isLoading, error, refetch } = useRoleDetailQuery(roleId, open);

  const groupedPermissions = useMemo(() => {
    if (!role) {
      return [];
    }
    const catalogByCode = new Map(permissionsCatalog.map((p) => [p.code, p]));
    const byModule = new Map<string, { code: string; description: string | null }[]>();

    for (const code of role.permissions) {
      const meta = catalogByCode.get(code);
      const moduleName = meta?.module ?? 'GENERAL';
      const list = byModule.get(moduleName) ?? [];
      list.push({ code, description: meta?.description ?? null });
      byModule.set(moduleName, list);
    }

    return Array.from(byModule.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [role, permissionsCatalog]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      aria-labelledby="role-detail-dialog-title"
    >
      <DialogTitle id="role-detail-dialog-title" sx={{ pr: 6 }}>
        Role Details
        <IconButton
          aria-label="Close role details"
          onClick={onClose}
          size="small"
          sx={{ position: 'absolute', right: 12, top: 12 }}
        >
          <Close fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        {isLoading ? (
          <LoadingSkeleton variant="detail" />
        ) : error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : role ? (
          <Stack spacing={2.5}>
            <Stack
              direction="row"
              spacing={2}
              sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <Box>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="h6">{role.name}</Typography>
                  <Chip label={role.code} size="small" color="primary" variant="outlined" />
                  {isSuperAdminRoleCode(role.code) && (
                    <Chip
                      icon={<ShieldOutlined fontSize="small" />}
                      label="Protected System Role"
                      size="small"
                      color="warning"
                      variant="outlined"
                    />
                  )}
                </Stack>
                {role.description && (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                    {role.description}
                  </Typography>
                )}
              </Box>
              <Chip label={`${role.permissions.length} permissions`} size="small" />
            </Stack>

            <Divider />

            {groupedPermissions.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No permissions are currently assigned to this role.
              </Typography>
            ) : (
              <Stack spacing={1.5}>
                {groupedPermissions.map(([moduleName, perms]) => (
                  <Paper key={moduleName} variant="outlined" sx={{ p: 1.5, borderRadius: 1.5 }}>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontWeight: 700, display: 'block', mb: 1 }}
                    >
                      {moduleName} ({perms.length})
                    </Typography>
                    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                      {perms.map((perm) => (
                        <Chip
                          key={perm.code}
                          label={perm.code}
                          size="small"
                          variant="outlined"
                          title={perm.description ?? undefined}
                        />
                      ))}
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            )}
          </Stack>
        ) : null}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose}>Close</Button>
        {role && canWrite && canEditTarget(role) && (
          <Button
            variant="contained"
            startIcon={<EditOutlined fontSize="small" />}
            onClick={() => {
              onClose();
              onEdit(role);
            }}
          >
            Edit Role
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
