import type { CredentialCsvRow } from '../types/notesheet.types';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function escapeCsvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) {
    return '';
  }
  let text = String(raw);
  if (FORMULA_PREFIX.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Generates and downloads a one-time credentials CSV file with columns:
 * University, Name, UserID/Email, Role, Department, PortalURL, TemporaryPassword
 */
export function downloadCredentialsCsv(
  rows: readonly CredentialCsvRow[],
  filenamePrefix = 'user_credentials',
): void {
  if (!rows || rows.length === 0) return;

  const headers = [
    'University',
    'Name',
    'UserID/Email',
    'Role',
    'Department',
    'PortalURL',
    'TemporaryPassword',
  ];

  const lines = [
    headers.map((h) => escapeCsvCell(h)).join(','),
    ...rows.map((r) =>
      [
        r.university,
        r.name,
        r.email,
        r.role,
        r.department,
        r.portalUrl,
        r.temporaryPassword,
      ]
        .map((cell) => escapeCsvCell(cell))
        .join(','),
    ),
  ];

  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}_${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
