import { CheckCircle2, Copy, Download, KeyRound, X } from 'lucide-react';
import { useState } from 'react';
import type { CredentialCsvRow } from '../../../types/notesheet.types';
import { downloadCredentialsCsv } from '../../../utils/credentials-csv';

interface CredentialsReadyBannerProps {
  title?: string;
  credentials: CredentialCsvRow[];
  filenamePrefix?: string;
  onDismiss?: () => void;
}

export function CredentialsReadyBanner({
  title,
  credentials,
  filenamePrefix = 'credentials',
  onDismiss,
}: CredentialsReadyBannerProps) {
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  if (!credentials || credentials.length === 0) {
    return null;
  }

  const single = credentials.length === 1 ? credentials[0] : null;

  const handleCopySingle = async (row: CredentialCsvRow) => {
    const snippet = [
      `University: ${row.university}`,
      `Portal: ${row.portalUrl}`,
      `Name: ${row.name}`,
      `UserID/Email: ${row.email}`,
      `Role: ${row.role}`,
      `Temporary Password: ${row.temporaryPassword}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedEmail(row.email);
      setTimeout(() => setCopiedEmail(null), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <div className="rounded-lg border border-emerald-300 bg-emerald-50/90 px-3 py-2.5 text-xs text-emerald-950 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-emerald-900">
            <KeyRound className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
            <span>
              {title ||
                (single
                  ? `One-Time Credentials Ready — ${single.name}`
                  : `${credentials.length} User Credentials Generated`)}
            </span>
          </div>

          {single ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-emerald-900">
              <span>
                Login: <strong className="font-mono">{single.email}</strong>
              </span>
              <span>
                Temp Password:{' '}
                <code className="rounded border border-emerald-300 bg-white px-1.5 py-0.5 font-mono font-bold text-slate-900 select-all">
                  {single.temporaryPassword}
                </code>
              </span>
            </div>
          ) : (
            <p className="text-[11px] text-emerald-800">
              Download the CSV now to share one-time login URLs and temporary passwords safely. Temporary passwords are not stored in plaintext in the database.
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {single && (
            <button
              type="button"
              onClick={() => void handleCopySingle(single)}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100/70"
            >
              {copiedEmail === single.email ? (
                <>
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => downloadCredentialsCsv(credentials, filenamePrefix)}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1 text-[11px] font-semibold text-white shadow-2xs transition hover:bg-emerald-800"
          >
            <Download className="h-3.5 w-3.5" />
            Download Credentials CSV
          </button>

          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss credentials banner"
              className="rounded p-1 text-emerald-700 hover:bg-emerald-200/60"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
