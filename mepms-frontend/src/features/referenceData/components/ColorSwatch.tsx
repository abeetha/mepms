import { Box, Tooltip } from '@mui/material';

export interface ColorSwatchProps {
  hexCode?: string | null;
  label?: string;
  size?: number;
}

const VALID_HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;

export function ColorSwatch({ hexCode, label, size = 20 }: ColorSwatchProps) {
  const isValidHex = Boolean(hexCode && VALID_HEX_REGEX.test(hexCode));
  const resolvedHex = isValidHex && hexCode ? hexCode.toUpperCase() : null;

  const swatch = (
    <Box
      role="img"
      aria-label={
        resolvedHex
          ? `${label ? `${label} ` : ''}color swatch ${resolvedHex}`
          : `${label ? `${label} ` : ''}no hex color assigned`
      }
      data-testid="color-swatch"
      data-hex={resolvedHex ?? ''}
      sx={{
        width: size,
        height: size,
        borderRadius: 0.75,
        flexShrink: 0,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: resolvedHex ?? 'grey.100',
        backgroundImage: resolvedHex
          ? undefined
          : 'linear-gradient(135deg, transparent 45%, rgba(0,0,0,0.22) 48%, rgba(0,0,0,0.22) 52%, transparent 55%)',
      }}
    />
  );

  return (
    <Tooltip title={resolvedHex ?? 'No hex color set'}>
      {swatch}
    </Tooltip>
  );
}
