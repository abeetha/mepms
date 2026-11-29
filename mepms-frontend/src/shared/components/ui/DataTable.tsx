import type { ReactNode } from 'react';
import {
  Card,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
} from '@mui/material';
import { EmptyState, type EmptyStateProps } from './EmptyState';
import { ErrorState } from './ErrorState';
import { LoadingSkeleton } from './LoadingSkeleton';
import { PaginationControls, type PaginationControlsProps } from './PaginationControls';

export type SortDirection = 'asc' | 'desc';

export interface DataTableColumn<T> {
  id: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  minWidth?: number;
  width?: number | string;
  sortable?: boolean;
  sortField?: string;
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string | number;
  ariaLabel: string;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  emptyState?: EmptyStateProps;
  sortBy?: string;
  sortDirection?: SortDirection;
  onSortChange?: (field: string, direction: SortDirection) => void;
  pagination?: PaginationControlsProps;
  onRowClick?: (row: T) => void;
  toolbar?: ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  ariaLabel,
  isLoading = false,
  error,
  onRetry,
  emptyState,
  sortBy,
  sortDirection = 'asc',
  onSortChange,
  pagination,
  onRowClick,
  toolbar,
}: DataTableProps<T>) {
  const handleSortClick = (field: string) => {
    if (!onSortChange) {
      return;
    }
    const isSameField = sortBy === field;
    const nextDirection: SortDirection = isSameField && sortDirection === 'asc' ? 'desc' : 'asc';
    onSortChange(field, nextDirection);
  };

  return (
    <Card>
      {toolbar}

      {isLoading ? (
        <LoadingSkeleton variant="table" rows={5} columns={Math.min(columns.length, 6)} />
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={emptyState?.title ?? 'No records found'}
          description={emptyState?.description}
          icon={emptyState?.icon}
          action={emptyState?.action}
        />
      ) : (
        <TableContainer>
          <Table size="medium" aria-label={ariaLabel}>
            <TableHead>
              <TableRow sx={{ bgcolor: 'grey.50' }}>
                {columns.map((column) => {
                  const field = column.sortField ?? column.id;
                  const canSort = Boolean(column.sortable && onSortChange);
                  const isActiveSort = canSort && sortBy === field;

                  return (
                    <TableCell
                      key={column.id}
                      align={column.align ?? 'left'}
                      sortDirection={isActiveSort ? sortDirection : false}
                      sx={{
                        fontWeight: 700,
                        fontSize: 12.5,
                        color: 'text.secondary',
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                        whiteSpace: 'nowrap',
                        minWidth: column.minWidth,
                        width: column.width,
                      }}
                    >
                      {canSort ? (
                        <TableSortLabel
                          active={isActiveSort}
                          direction={isActiveSort ? sortDirection : 'asc'}
                          onClick={() => handleSortClick(field)}
                        >
                          {column.label}
                        </TableSortLabel>
                      ) : (
                        column.label
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => (
                <TableRow
                  key={rowKey(row)}
                  hover
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  sx={{
                    cursor: onRowClick ? 'pointer' : 'default',
                    '&:last-child td': { borderBottom: 0 },
                  }}
                >
                  {columns.map((column) => (
                    <TableCell key={column.id} align={column.align ?? 'left'}>
                      {column.render(row)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {pagination && !error && (
        <PaginationControls
          {...pagination}
          disabled={isLoading || pagination.disabled}
        />
      )}
    </Card>
  );
}
