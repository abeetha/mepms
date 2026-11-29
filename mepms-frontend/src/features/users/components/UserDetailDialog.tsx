import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import Close from '@mui/icons-material/Close';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { ErrorState } from '../../../shared/components/ui/ErrorState';
import { LoadingSkeleton } from '../../../shared/components/ui/LoadingSkeleton';
import { StatusChip } from '../../../shared/components/ui/StatusChip';
import { formatDateTime } from '../../../shared/utils/formatters';
import { SUPER_ADMIN_ROLE_CODE } from '../../roles/types';
import { useUserDetailQuery } from '../hooks/useUsers';
import type { UserRecord } from '../types';

export interface UserDetailDialogProps {
  open: boolean;
  userId: number | null;
  canWrite: boolean;
  canEditTarget: (user: UserRecord) => boolean;
  onClose: () => void;
  onEdit: (user: UserRecord) => void;
}

export function UserDetailDialog({
  open,
  userId,
  canWrite,
  canEditTarget,
  onClose,
  onEdit,
}: UserDetailDialogProps) {
  const { data: user, isLoading, error, refetch } = useUserDetailQuery(userId, open);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="user-detail-dialog-title"
    >
      <DialogTitle id="user-detail-dialog-title" sx={{ pr: 6 }}>
        User Details
        <IconButton
          aria-label="Close user details"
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
        ) : user ? (
          <Stack spacing={2.5}>
            <Stack
              direction="row"
              spacing={2}
              sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <Box>
                <Typography variant="h6">{user.fullName}</Typography>
                <Typography variant="body2" color="text.secondary">
                  @{user.username} · ID #{user.id}
                </Typography>
              </Box>
              <StatusChip
                label={user.active ? 'Active' : 'Inactive'}
                tone={user.active ? 'success' : 'error'}
              />
            </Stack>

            <Divider />

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Email
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {user.email}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Account Status
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {user.active ? 'Enabled for authentication' : 'Disabled (sessions revoked)'}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Created At
                </Typography>
                <Typography variant="body2">{formatDateTime(user.createdAt)}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Last Updated
                </Typography>
                <Typography variant="body2">{formatDateTime(user.updatedAt)}</Typography>
              </Grid>
            </Grid>

            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                Assigned Roles ({user.roles.length})
              </Typography>
              <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                {user.roles.map((roleCode) => (
                  <Chip
                    key={roleCode}
                    label={roleCode}
                    size="small"
                    color={roleCode === SUPER_ADMIN_ROLE_CODE ? 'warning' : 'primary'}
                    variant="outlined"
                  />
                ))}
              </Stack>
            </Box>
          </Stack>
        ) : null}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose}>Close</Button>
        {user && canWrite && canEditTarget(user) && (
          <Button
            variant="contained"
            startIcon={<EditOutlined fontSize="small" />}
            onClick={() => {
              onClose();
              onEdit(user);
            }}
          >
            Edit User
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
