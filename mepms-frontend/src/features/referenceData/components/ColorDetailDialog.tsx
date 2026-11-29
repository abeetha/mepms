import {
  Box,
  Button,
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
import { useColorDetailQuery } from '../hooks/useColors';
import type { ColorRecord } from '../types';
import { ColorSwatch } from './ColorSwatch';

export interface ColorDetailDialogProps {
  open: boolean;
  colorId: number | null;
  canWrite: boolean;
  onClose: () => void;
  onEdit: (record: ColorRecord) => void;
}

export function ColorDetailDialog({
  open,
  colorId,
  canWrite,
  onClose,
  onEdit,
}: ColorDetailDialogProps) {
  const { data: color, isLoading, error, refetch } = useColorDetailQuery(colorId, open);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="color-detail-dialog-title"
    >
      <DialogTitle id="color-detail-dialog-title" sx={{ pr: 6 }}>
        Color Details
        <IconButton
          aria-label="Close color details"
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
        ) : color ? (
          <Stack spacing={2.5}>
            <Stack
              direction="row"
              spacing={2}
              sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <ColorSwatch hexCode={color.hexCode} label={color.name} size={36} />
                <Box>
                  <Typography variant="h6">{color.name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {color.code} · ID #{color.id}
                  </Typography>
                </Box>
              </Stack>
              <StatusChip
                label={color.active ? 'Active' : 'Inactive'}
                tone={color.active ? 'success' : 'error'}
              />
            </Stack>

            <Divider />

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Hex Code
                </Typography>
                <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 500 }}>
                  {color.hexCode || '—'}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Pantone Code
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {color.pantoneCode || '—'}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <Typography variant="caption" color="text.secondary">
                  Description
                </Typography>
                <Typography variant="body2">{color.description || '—'}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Created At
                </Typography>
                <Typography variant="body2">{formatDateTime(color.createdAt)}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Last Updated
                </Typography>
                <Typography variant="body2">{formatDateTime(color.updatedAt)}</Typography>
              </Grid>
            </Grid>
          </Stack>
        ) : null}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose}>Close</Button>
        {color && canWrite && (
          <Button
            variant="contained"
            startIcon={<EditOutlined fontSize="small" />}
            onClick={() => {
              onClose();
              onEdit(color);
            }}
          >
            Edit Color
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
