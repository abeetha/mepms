import { TablePagination } from '@mui/material';

export interface PaginationControlsProps {
  page: number;
  size: number;
  totalElements: number;
  onPageChange: (nextPage: number) => void;
  onSizeChange: (nextSize: number) => void;
  rowsPerPageOptions?: readonly number[];
  disabled?: boolean;
}

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

export function PaginationControls({
  page,
  size,
  totalElements,
  onPageChange,
  onSizeChange,
  rowsPerPageOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  disabled = false,
}: PaginationControlsProps) {
  return (
    <TablePagination
      component="div"
      count={totalElements}
      page={page}
      rowsPerPage={size}
      rowsPerPageOptions={[...rowsPerPageOptions]}
      onPageChange={(_, nextPage) => onPageChange(nextPage)}
      onRowsPerPageChange={(event) => {
        const parsed = Number.parseInt(event.target.value, 10);
        if (!Number.isNaN(parsed) && parsed > 0) {
          onSizeChange(parsed);
        }
      }}
      disabled={disabled}
      showFirstButton
      showLastButton
      sx={{
        borderTop: '1px solid',
        borderColor: 'divider',
      }}
    />
  );
}
