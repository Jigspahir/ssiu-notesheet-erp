export interface CsvExportColumn<T> {
  header: string;
  value: (row: T, index: number) => string | number | boolean | Date | null | undefined;
}

const FORMULA_PREFIX_PATTERN = /^[=+\-@\t\r]/;

/**
 * Escapes a single CSV cell per RFC 4180 and neutralizes spreadsheet formula injection.
 */
export function escapeCsvCell(
  raw: string | number | boolean | Date | null | undefined,
): string {
  if (raw === null || raw === undefined) {
    return '';
  }

  let str =
    raw instanceof Date
      ? raw.toISOString()
      : typeof raw === 'boolean'
        ? raw
          ? 'true'
          : 'false'
        : String(raw);

  // Guard against Excel / Sheets CSV formula injection (DDE / macro formulas).
  if (FORMULA_PREFIX_PATTERN.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

/**
 * Serializes typed rows into UTF-8 BOM CSV text safe for spreadsheet download.
 */
export function serializeCsv<T>(
  columns: ReadonlyArray<CsvExportColumn<T>>,
  rows: readonly T[],
): string {
  const headerLine = columns.map((col) => escapeCsvCell(col.header)).join(',');
  const dataLines = rows.map((row, index) =>
    columns.map((col) => escapeCsvCell(col.value(row, index))).join(','),
  );
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}
