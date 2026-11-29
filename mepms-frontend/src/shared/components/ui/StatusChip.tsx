import { Chip, type ChipProps } from '@mui/material';

export type StatusTone = 'success' | 'error' | 'warning' | 'info' | 'default' | 'primary';

export interface StatusChipProps {
  label: string;
  tone?: StatusTone;
  size?: ChipProps['size'];
  variant?: ChipProps['variant'];
}

export function StatusChip({
  label,
  tone = 'default',
  size = 'small',
  variant = 'outlined',
}: StatusChipProps) {
  return (
    <Chip
      label={label}
      color={tone}
      size={size}
      variant={variant}
      sx={{ fontWeight: 600 }}
    />
  );
}
