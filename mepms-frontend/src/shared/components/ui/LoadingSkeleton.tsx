import { Box, Skeleton, Stack } from '@mui/material';

export interface LoadingSkeletonProps {
  variant?: 'table' | 'cards' | 'detail';
  rows?: number;
  columns?: number;
}

export function LoadingSkeleton({
  variant = 'table',
  rows = 5,
  columns = 5,
}: LoadingSkeletonProps) {
  if (variant === 'detail') {
    return (
      <Stack spacing={2} role="status" aria-label="Loading details" sx={{ py: 1 }}>
        <Skeleton variant="text" width="45%" height={30} />
        <Skeleton variant="rounded" height={64} />
        <Skeleton variant="rounded" height={110} />
      </Stack>
    );
  }

  if (variant === 'cards') {
    return (
      <Stack spacing={2} role="status" aria-label="Loading content">
        {Array.from({ length: rows }).map((_, idx) => (
          <Skeleton key={idx} variant="rounded" height={88} />
        ))}
      </Stack>
    );
  }

  return (
    <Box role="status" aria-label="Loading table data" sx={{ p: 2 }}>
      <Stack spacing={1.5}>
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <Stack key={rowIdx} direction="row" spacing={2}>
            {Array.from({ length: columns }).map((__, colIdx) => (
              <Skeleton
                key={colIdx}
                variant="rounded"
                height={28}
                sx={{ flex: colIdx === 0 ? 1.5 : 1 }}
              />
            ))}
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}
