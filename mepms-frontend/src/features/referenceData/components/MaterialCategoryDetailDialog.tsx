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
import { StatusChip, type StatusTone } from '../../../shared/components/ui/StatusChip';
import { formatDateTime } from '../../../shared/utils/formatters';
import { useMaterialCategoryDetailQuery } from '../hooks/useMaterialCategories';
import type { MaterialCategoryRecord, MaterialType } from '../types';

function toneForMaterialType(type: MaterialType): StatusTone {
  switch (type) {
    case 'FABRIC':
      return 'primary';
    case 'TRIM':
      return 'info';
    case 'PACKAGING':
      return 'warning';
    default:
      return 'default';
  }
}

export interface MaterialCategoryDetailDialogProps {
  open: boolean;
  categoryId: number | null;
  canWrite: boolean;
  onClose: () => void;
  onEdit: (record: MaterialCategoryRecord) => void;
}

export function MaterialCategoryDetailDialog({
  open,
  categoryId,
  canWrite,
  onClose,
  onEdit,
}: MaterialCategoryDetailDialogProps) {
  const { data: category, isLoading, error, refetch } = useMaterialCategoryDetailQuery(
    categoryId,
    open,
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="material-category-detail-dialog-title"
    >
      <DialogTitle id="material-category-detail-dialog-title" sx={{ pr: 6 }}>
        Material Category Details
        <IconButton
          aria-label="Close material category details"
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
        ) : category ? (
          <Stack spacing={2.5}>
            <Stack
              direction="row"
              spacing={2}
              sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <Box>
                <Typography variant="h6">{category.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {category.code} · ID #{category.id}
                </Typography>
              </Box>
              <StatusChip
                label={category.active ? 'Active' : 'Inactive'}
                tone={category.active ? 'success' : 'error'}
              />
            </Stack>

            <Divider />

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Material Type
                </Typography>
                <Box sx={{ mt: 0.5 }}>
                  <StatusChip
                    label={category.materialType}
                    tone={toneForMaterialType(category.materialType)}
                  />
                </Box>
              </Grid>
              <Grid size={{ xs: 12 }}>
                <Typography variant="caption" color="text.secondary">
                  Description
                </Typography>
                <Typography variant="body2">{category.description || '—'}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Created At
                </Typography>
                <Typography variant="body2">{formatDateTime(category.createdAt)}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary">
                  Last Updated
                </Typography>
                <Typography variant="body2">{formatDateTime(category.updatedAt)}</Typography>
              </Grid>
            </Grid>
          </Stack>
        ) : null}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose}>Close</Button>
        {category && canWrite && (
          <Button
            variant="contained"
            startIcon={<EditOutlined fontSize="small" />}
            onClick={() => {
              onClose();
              onEdit(category);
            }}
          >
            Edit Category
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
