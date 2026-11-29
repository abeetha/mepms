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
import { useUnitOfMeasurementDetailQuery } from '../hooks/useUnitsOfMeasurement';
import type { UnitOfMeasurementRecord } from '../types';

export interface UnitOfMeasurementDetailDialogProps {
  open: boolean;
  uomId: number | null;
  canWrite: boolean;
  onClose: () => void;
  onEdit: (record: UnitOfMeasurementRecord) => void;
}

export function UnitOfMeasurementDetailDialog({
  open,
  uomId,
  canWrite,
  onClose,
  onEdit,
}: UnitOfMeasurementDetailDialogProps) {
  const { data: uom, isLoading, error, refetch } = useUnitOfMeasurementDetailQuery(uomId, open);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="uom-detail-dialog-title"
    >
      <DialogTitle id="uom-detail-dialog-title" sx={{ pr: 6 }}>
        Unit of Measurement Details
        <IconButton
          aria-label="Close unit details"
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
        ) : uom ? (
          <Stack spacing={2.5}>
            <Stack
              direction="row"
              spacing={2}
              sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <Box>
                <Typography variant="h6">{uom.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {uom.code} ({uom.symbol}) · ID #{uom.id}
                </Typography>
              </Box>
              <StatusChip
                label={uom.active ? 'Active' : 'Inactive'}
                tone={uom.active ? 'success' : 'error'}
              />
            </Stack>

            <Divider />

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Category
                </Typography>
                <Box sx={{ mt: 0.5 }}>
                  <StatusChip label={uom.category} tone="primary" />
                </Box>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Decimal Precision
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {uom.decimalPrecision} decimal {uom.decimalPrecision === 1 ? 'place' : 'places'}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <Typography variant="caption" color="text.secondary">
                  Description
                </Typography>
                <Typography variant="body2">{uom.description || '—'}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Created At
                </Typography>
                <Typography variant="body2">{formatDateTime(uom.createdAt)}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Last Updated
                </Typography>
                <Typography variant="body2">{formatDateTime(uom.updatedAt)}</Typography>
              </Grid>
            </Grid>
          </Stack>
        ) : null}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose}>Close</Button>
        {uom && canWrite && (
          <Button
            variant="contained"
            startIcon={<EditOutlined fontSize="small" />}
            onClick={() => {
              onClose();
              onEdit(uom);
            }}
          >
            Edit Unit
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
