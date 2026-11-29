import { useEffect, useState } from 'react';
import { IconButton, InputAdornment, TextField, type TextFieldProps } from '@mui/material';
import Clear from '@mui/icons-material/Clear';
import Search from '@mui/icons-material/Search';

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  debounceMs?: number;
  maxLength?: number;
  fullWidth?: boolean;
  size?: TextFieldProps['size'];
  sx?: TextFieldProps['sx'];
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search...',
  label,
  debounceMs = 250,
  maxLength = 150,
  fullWidth = false,
  size = 'small',
  sx,
}: SearchInputProps) {
  const [draft, setDraft] = useState(value);
  const [prevValue, setPrevValue] = useState(value);

  if (prevValue !== value) {
    setPrevValue(value);
    setDraft(value);
  }

  useEffect(() => {
    if (draft === value) {
      return;
    }
    const timer = window.setTimeout(() => {
      onChange(draft);
    }, debounceMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [draft, value, debounceMs, onChange]);

  const handleClear = () => {
    setDraft('');
    onChange('');
  };

  return (
    <TextField
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          if (draft !== value) {
            onChange(draft);
          }
        }
      }}
      label={label}
      placeholder={placeholder}
      size={size}
      fullWidth={fullWidth}
      sx={sx}
      slotProps={{
        htmlInput: {
          maxLength,
          'aria-label': label ?? placeholder,
        },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <Search fontSize="small" color="action" />
            </InputAdornment>
          ),
          endAdornment: draft ? (
            <InputAdornment position="end">
              <IconButton
                size="small"
                aria-label="Clear search"
                onClick={handleClear}
                edge="end"
              >
                <Clear fontSize="small" />
              </IconButton>
            </InputAdornment>
          ) : undefined,
        },
      }}
    />
  );
}
