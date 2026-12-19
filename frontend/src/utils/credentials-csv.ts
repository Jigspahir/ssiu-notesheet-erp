import type {
  CredentialCsvRow,
  OnboardingSummary,
} from '../types/notesheet.types';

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

/**
 * Generates and downloads a combined one-time Onboarding Credentials & Setup CSV
 * containing initial admin credentials, SaaS subscription plan details, and
 * seeded Org Units, Roles, and Starter Notesheet Categories.
 */
export function downloadOnboardingCredentialsAndSetupCsv(
  credential: CredentialCsvRow,
  summary: OnboardingSummary | undefined,
  filenamePrefix = 'university_onboarding_setup',
): void {
  const rows: Array<Array<string | number>> = [
    ['Section', 'Item / Key', 'Code / Role', 'Value / Login / Target', 'Details'],
    [
      'ADMIN_CREDENTIAL',
      credential.name,
      credential.role,
      credential.email,
      `Portal: ${credential.portalUrl} | Unit: ${credential.department} | Temp Password: ${credential.temporaryPassword}`,
    ],
  ];

  if (summary) {
    rows.push([
      'SUBSCRIPTION',
      'Plan & Quota',
      summary.planName,
      `${summary.maxUsers} Max Users`,
      `Cycle: ${summary.billingCycle} | Amount: INR ${summary.annualAmount} | Status: ${summary.paymentStatus} | Period: ${summary.subscriptionStartDate ?? '—'} to ${summary.subscriptionEndDate ?? '—'}${summary.initialInvoiceNumber ? ` | Invoice: ${summary.initialInvoiceNumber}` : ''}`,
    ]);
    for (const unit of summary.seededOrgUnits) {
      rows.push([
        'ORG_UNIT',
        unit.name,
        unit.code,
        unit.type,
        'Seeded tenant org unit',
      ]);
    }
    for (const roleCode of summary.seededRoles) {
      rows.push([
        'ROLE',
        roleCode,
        roleCode,
        'University Role',
        'Seeded standard university role',
      ]);
    }
    for (const cat of summary.seededCategories) {
      rows.push([
        'NOTESHEET_CATEGORY',
        cat.name,
        cat.code,
        cat.notesheetType,
        'Starter notesheet category',
      ]);
    }
  }

  const lines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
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
