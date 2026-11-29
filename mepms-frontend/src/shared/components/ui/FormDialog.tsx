import type { FormEventHandler, ReactNode } from 'react';
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
  type DialogProps,
} from '@mui/material';
import Close from '@mui/icons-material/Close';

export interface FormDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  submitLabel?: string;
  cancelLabel?: string;
  isSubmitting?: boolean;
  disableSubmit?: boolean;
  errorMessage?: string | null;
  maxWidth?: DialogProps['maxWidth'];
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
}

export function FormDialog({
  open,
  title,
  subtitle,
  submitLabel = 'Save',
  cancelLabel = 'Cancel',
  isSubmitting = false,
  disableSubmit = false,
  errorMessage,
  maxWidth = 'sm',
  onClose,
  onSubmit,
  children,
}: FormDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={isSubmitting ? undefined : onClose}
      maxWidth={maxWidth}
      fullWidth
      aria-labelledby="form-dialog-title"
    >
      <DialogTitle id="form-dialog-title" sx={{ pr: 6 }}>
        <Typography variant="h6" component="span" sx={{ display: 'block' }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            {subtitle}
          </Typography>
        )}
        <IconButton
          aria-label="Close dialog"
          onClick={onClose}
          disabled={isSubmitting}
          sx={{ position: 'absolute', right: 12, top: 12 }}
          size="small"
        >
          <Close fontSize="small" />
        </IconButton>
      </DialogTitle>

      <form onSubmit={onSubmit} noValidate>
        <DialogContent dividers>
          <Stack spacing={2.25}>
            {errorMessage && (
              <Alert severity="error" role="alert">
                {errorMessage}
              </Alert>
            )}
            {children}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} disabled={isSubmitting}>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={isSubmitting || disableSubmit}
            startIcon={isSubmitting ? <CircularProgress size={16} color="inherit" /> : undefined}
          >
            {isSubmitting ? 'Saving...' : submitLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
