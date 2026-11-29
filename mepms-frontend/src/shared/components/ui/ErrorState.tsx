import { Alert, AlertTitle, Box, Button } from '@mui/material';
import Refresh from '@mui/icons-material/Refresh';
import { normalizeApiError } from '../../api/problemDetail';

export interface ErrorStateProps {
  error: unknown;
  title?: string;
  onRetry?: () => void;
}

export function ErrorState({ error, title, onRetry }: ErrorStateProps) {
  const apiError = normalizeApiError(error);
  const heading = title ?? apiError.title;

  return (
    <Box sx={{ p: 2 }}>
      <Alert
        severity="error"
        role="alert"
        action={
          onRetry ? (
            <Button
              color="inherit"
              size="small"
              startIcon={<Refresh fontSize="small" />}
              onClick={onRetry}
            >
              Retry
            </Button>
          ) : undefined
        }
      >
        <AlertTitle>{heading}</AlertTitle>
        {apiError.detail}
      </Alert>
    </Box>
  );
}
