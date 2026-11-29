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
import { useSizeDetailQuery } from '../hooks/useSizes';
import type { SizeRecord } from '../types';

export interface SizeDetailDialogProps {
  open: boolean;
  sizeId: number | null;
  canWrite: boolean;
  onClose: () => void;
  onEdit: (record: SizeRecord) => void;
}

export function SizeDetailDialog({
  open,
  sizeId,
  canWrite,
  onClose,
  onEdit,
}: SizeDetailDialogProps) {
  const { data: size, isLoading, error, refetch } = useSizeDetailQuery(sizeId, open);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="size-detail-dialog-title"
    >
      <DialogTitle id="size-detail-dialog-title" sx={{ pr: 6 }}>
        Size Details
        <IconButton
          aria-label="Close size details"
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
        ) : size ? (
          <Stack spacing={2.5}>
            <Stack
              direction="row"
              spacing={2}
              sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <Box>
                <Typography variant="h6">{size.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {size.code} · ID #{size.id}
                </Typography>
              </Box>
              <StatusChip
                label={size.active ? 'Active' : 'Inactive'}
                tone={size.active ? 'success' : 'error'}
              />
            </Stack>

            <Divider />

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Size Group
                </Typography>
                <Box sx={{ mt: 0.5 }}>
                  <Chip label={size.sizeGroup} size="small" color="primary" variant="outlined" />
                </Box>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Progression Sort Order
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {size.sortOrder}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <Typography variant="caption" color="text.secondary">
                  Description
                </Typography>
                <Typography variant="body2">{size.description || '—'}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Created At
                </Typography>
                <Typography variant="body2">{formatDateTime(size.createdAt)}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Last Updated
                </Typography>
                <Typography variant="body2">{formatDateTime(size.updatedAt)}</Typography>
              </Grid>
            </Grid>
          </Stack>
        ) : null}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose}>Close</Button>
        {size && canWrite && (
          <Button
            variant="contained"
            startIcon={<EditOutlined fontSize="small" />}
            onClick={() => {
              onClose();
              onEdit(size);
            }}
          >
            Edit Size
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
