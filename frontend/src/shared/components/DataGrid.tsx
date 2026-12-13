import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
} from 'lucide-react';
import type { ReactNode } from 'react';

export type SortDirection = 'asc' | 'desc';

export interface DataGridSortState {
  key: string;
  direction: SortDirection;
}

export interface DataGridColumn<T> {
  key: string;
  header: string;
  headerTitle?: string;
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;
  sticky?: 'left' | 'right';
  className?: string;
  headerClassName?: string;
  render: (row: T, rowIndex: number) => ReactNode;
}

export const EXCEL_GRID_CLASSES = {
  wrapper: 'overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xs',
  table: 'min-w-full border-separate border-spacing-0 text-[12px] leading-tight',
  thead:
    'sticky top-0 z-20 bg-slate-100 text-[10.5px] font-bold tracking-wide text-slate-700 uppercase',
  th: 'border-r border-b border-slate-300 bg-slate-100 px-2 py-1.5 whitespace-nowrap select-none last:border-r-0',
  tr: 'group odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70',
  td: 'border-r border-b border-slate-200 px-2 py-1.5 align-middle last:border-r-0',
  tfootTd:
    'border-r border-t border-slate-300 bg-slate-100/90 px-2 py-1.5 text-[12px] font-bold text-slate-900 last:border-r-0',
} as const;

interface DataGridProps<T> {
  columns: Array<DataGridColumn<T>>;
  data: T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  error?: string | null;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  sort?: DataGridSortState | null;
  onSortChange?: (sort: DataGridSortState | null) => void;
  compact?: boolean;
  nowrapCells?: boolean;
  footer?: ReactNode;
  pagination?: {
    page: number;
    pageSize: number;
    pageSizeOptions?: readonly number[];
    totalPages: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange?: (pageSize: number) => void;
  };
}

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

export function DataGrid<T>({
  columns,
  data,
  rowKey,
  loading = false,
  error = null,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your filters or create a new record.',
  onRowClick,
  sort = null,
  onSortChange,
  compact = false,
  nowrapCells = true,
  footer,
  pagination,
}: DataGridProps<T>) {
  if (error) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
        {error}
      </div>
    );
  }

  const handleHeaderSort = (col: DataGridColumn<T>) => {
    if (!col.sortable || !onSortChange) return;
    if (!sort || sort.key !== col.key) {
      onSortChange({ key: col.key, direction: 'asc' });
    } else if (sort.direction === 'asc') {
      onSortChange({ key: col.key, direction: 'desc' });
    } else {
      onSortChange(null);
    }
  };

  const getStickyHeaderClass = (sticky?: 'left' | 'right'): string => {
    if (sticky === 'left') {
      return 'sticky left-0 z-30 bg-slate-100 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.12)]';
    }
    if (sticky === 'right') {
      return 'sticky right-0 z-30 border-l border-slate-300 bg-slate-100 shadow-[-2px_0_4px_-2px_rgba(15,23,42,0.12)]';
    }
    return '';
  };

  const getStickyCellClass = (sticky?: 'left' | 'right'): string => {
    if (sticky === 'left') {
      return 'sticky left-0 z-10 bg-white group-even:bg-slate-50 group-hover:bg-blue-50 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.1)]';
    }
    if (sticky === 'right') {
      return 'sticky right-0 z-10 border-l border-slate-200 bg-white group-even:bg-slate-50 group-hover:bg-blue-50 shadow-[-2px_0_4px_-2px_rgba(15,23,42,0.1)]';
    }
    return '';
  };

  const alignClass = (align?: 'left' | 'right' | 'center'): string =>
    align === 'right'
      ? 'text-right'
      : align === 'center'
        ? 'text-center'
        : 'text-left';

  const startRow =
    pagination && pagination.total > 0
      ? (pagination.page - 1) * pagination.pageSize + 1
      : 0;
  const endRow =
    pagination && pagination.total > 0
      ? Math.min(pagination.page * pagination.pageSize, pagination.total)
      : 0;

  return (
    <div className={EXCEL_GRID_CLASSES.wrapper}>
      <div
        className={
          compact
            ? 'overflow-x-auto'
            : 'max-h-[calc(100vh-280px)] overflow-auto'
        }
      >
        <table className={EXCEL_GRID_CLASSES.table}>
          <thead className={EXCEL_GRID_CLASSES.thead}>
            <tr>
              {columns.map((col) => {
                const isSorted = sort?.key === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    title={col.headerTitle}
                    onClick={
                      col.sortable ? () => handleHeaderSort(col) : undefined
                    }
                    className={`${EXCEL_GRID_CLASSES.th} ${alignClass(
                      col.align,
                    )} ${
                      col.sortable ? 'cursor-pointer hover:bg-slate-200/70' : ''
                    } ${getStickyHeaderClass(col.sticky)} ${
                      col.headerClassName ?? col.className ?? ''
                    }`}
                  >
                    <span
                      className={`inline-flex items-center gap-1 ${
                        col.align === 'right' ? 'flex-row-reverse' : ''
                      }`}
                    >
                      <span>{col.header}</span>
                      {col.sortable &&
                        (isSorted ? (
                          sort?.direction === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-blue-600" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-blue-600" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 text-slate-400" />
                        ))}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="bg-white text-slate-800">
            {loading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse odd:bg-white even:bg-slate-50/70">
                  {columns.map((col) => (
                    <td key={col.key} className={EXCEL_GRID_CLASSES.td}>
                      <div className="h-3.5 w-3/4 rounded bg-slate-200/70" />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-5 text-center"
                >
                  <div className="mx-auto flex max-w-md flex-col items-center gap-1 text-slate-500">
                    <Inbox className="h-5 w-5 text-slate-400" />
                    <p className="text-xs font-semibold text-slate-700">
                      {emptyTitle}
                    </p>
                    <p className="text-[11px]">{emptyDescription}</p>
                  </div>
                </td>
              </tr>
            ) : (
              data.map((row, rowIndex) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`${EXCEL_GRID_CLASSES.tr} ${
                    onRowClick ? 'cursor-pointer' : ''
                  }`}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`${EXCEL_GRID_CLASSES.td} ${
                        nowrapCells ? 'whitespace-nowrap' : ''
                      } ${alignClass(col.align)} ${getStickyCellClass(
                        col.sticky,
                      )} ${col.className ?? ''}`}
                    >
                      {col.render(row, rowIndex)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>

          {footer && <tfoot>{footer}</tfoot>}
        </table>
      </div>

      {pagination && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 text-[11.5px] text-slate-600">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              {pagination.total > 0 ? (
                <>
                  Showing <strong>{startRow}</strong>–<strong>{endRow}</strong>{' '}
                  of <strong>{pagination.total}</strong>
                </>
              ) : (
                '0 records'
              )}
            </span>

            {pagination.onPageSizeChange && (
              <label className="inline-flex items-center gap-1.5">
                <span className="text-slate-500">Rows:</span>
                <select
                  value={pagination.pageSize}
                  onChange={(e) =>
                    pagination.onPageSizeChange?.(Number(e.target.value))
                  }
                  className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[11.5px] font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  {(
                    pagination.pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS
                  ).map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span>
              Page <strong>{pagination.page}</strong> of{' '}
              <strong>{pagination.totalPages}</strong>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => pagination.onPageChange(pagination.page - 1)}
                className="inline-flex items-center gap-0.5 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => pagination.onPageChange(pagination.page + 1)}
                className="inline-flex items-center gap-0.5 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
