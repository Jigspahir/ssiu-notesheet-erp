import { AlertTriangle, Building2, ExternalLink } from 'lucide-react';

interface UniversityNotFoundPageProps {
  slug: string;
  message?: string | null;
}

export function UniversityNotFoundPage({
  slug,
  message,
}: UniversityNotFoundPageProps) {
  const rootUrl = (() => {
    if (typeof window === 'undefined') return '/';
    const { protocol, hostname, port } = window.location;
    const parts = hostname.toLowerCase().split('.').filter(Boolean);
    if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
      return `${protocol}//localhost${port ? `:${port}` : ''}/login`;
    }
    const base =
      parts.length >= 4 && parts.slice(-2).join('.') === 'co.in'
        ? parts.slice(-3).join('.')
        : parts.slice(-2).join('.');
    return `${protocol}//erp.${base}${port ? `:${port}` : ''}/login`;
  })();

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 text-slate-900">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-600">
          <AlertTriangle className="h-6 w-6" />
        </div>

        <h1 className="text-base font-bold text-slate-900">
          University Portal Not Found
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
          No active university ERP workspace is configured for subdomain{' '}
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-900">
            {slug}
          </span>
          .
        </p>

        {message && (
          <p className="mt-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500">
            {message}
          </p>
        )}

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <a
            href={rootUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Building2 className="h-3.5 w-3.5" />
            Open Primary ERP Portal
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
