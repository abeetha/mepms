import { Box, CircularProgress, Stack, Typography } from '@mui/material';

export function AuthLoadingScreen() {
  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        p: 3,
      }}
    >
      <Stack spacing={2} sx={{ alignItems: 'center' }}>
        <CircularProgress size={32} aria-label="Loading authentication state" />
        <Typography variant="body2" color="text.secondary">
          Restoring session...
        </Typography>
      </Stack>
    </Box>
  );
}
