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
import { useProductCategoryDetailQuery } from '../hooks/useProductCategories';
import type { ProductCategoryRecord } from '../types';

export interface ProductCategoryDetailDialogProps {
  open: boolean;
  categoryId: number | null;
  canWrite: boolean;
  onClose: () => void;
  onEdit: (record: ProductCategoryRecord) => void;
}

export function ProductCategoryDetailDialog({
  open,
  categoryId,
  canWrite,
  onClose,
  onEdit,
}: ProductCategoryDetailDialogProps) {
  const { data: category, isLoading, error, refetch } = useProductCategoryDetailQuery(
    categoryId,
    open,
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="product-category-detail-dialog-title"
    >
      <DialogTitle id="product-category-detail-dialog-title" sx={{ pr: 6 }}>
        Product Category Details
        <IconButton
          aria-label="Close product category details"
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
