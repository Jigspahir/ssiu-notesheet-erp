import { AlertTriangle, Building2, ExternalLink, PauseCircle } from 'lucide-react';
import { buildTenantPortalUrl, DEFAULT_TENANT_SLUG } from '../utils/tenant';

interface UniversityNotFoundPageProps {
  slug: string;
  message?: string | null;
}

function extractInstitutionName(slug: string, message?: string | null): string {
  const match = message?.match(/University portal '([^']+)'/i);
  const extracted = match?.[1]?.trim();

  if (extracted && extracted.toLowerCase() !== slug.trim().toLowerCase()) {
    return extracted;
  }

  if (slug.trim().toLowerCase() === DEFAULT_TENANT_SLUG) {
    return 'Swarrnim Startup & Innovation University';
  }

  return `${slug.trim().toUpperCase()} University Administration`;
}

export function UniversityNotFoundPage({
  slug,
  message,
}: UniversityNotFoundPageProps) {
  const rootUrl = buildTenantPortalUrl(DEFAULT_TENANT_SLUG);
  const normalizedMessage = (message ?? '').toLowerCase();
  const isSuspended =
    normalizedMessage.includes('suspended') ||
    normalizedMessage.includes('inactive') ||
    normalizedMessage.includes('disabled');

  const institutionName = extractInstitutionName(slug, message);

  if (isSuspended) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
        <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
          <div className="flex flex-col items-center text-center">
            <div className="mb-3.5 inline-flex h-12 w-12 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-600">
              <PauseCircle className="h-6 w-6" />
            </div>

            <span className="mb-2 inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-700">
              Service Temporarily Paused
            </span>

            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Portal Access Paused
            </h1>

            <p className="mt-1.5 text-sm text-slate-600">
              Access for{' '}
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800">
                {slug}
              </span>{' '}
              is temporarily unavailable.
            </p>
          </div>

          <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700">
                <Building2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  Campus / Administration Contact
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 break-words">
                  {institutionName}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3.5 rounded-lg border border-amber-200/80 bg-amber-50/70 px-4 py-3.5 text-left">
            <p className="text-xs leading-relaxed text-slate-700">
              This portal is temporarily on hold due to administrative or
              subscription maintenance. If you have any queries or need
              assistance, please contact your respective University or College
              administration.
            </p>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-3.5 text-center">
            <p className="text-[11px] text-slate-500">
              Please reach out directly to your campus administration office for
              further updates regarding portal restoration.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-700">
          <AlertTriangle className="h-5 w-5" />
        </div>

        <h1 className="text-lg font-semibold text-slate-900">
          University Portal Not Found
        </h1>
        <p className="mt-1.5 text-xs text-slate-600">
          We could not find an active ERP portal for{' '}
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-medium text-slate-800">
            {slug}
          </span>
          .
        </p>

        {message && (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            {message}
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2">
          <a
            href={rootUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
          >
            Open Primary ERP Portal
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
