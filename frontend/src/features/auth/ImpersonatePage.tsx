import { AlertTriangle, Loader2, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTenant } from '../../context/TenantContext';

function extractTokenFromLocation(): string | null {
  if (typeof window === 'undefined') return null;

  const hash = window.location.hash || '';
  if (hash.startsWith('#')) {
    const hashParams = new URLSearchParams(hash.slice(1));
    const fromHash = hashParams.get('token');
    if (fromHash && fromHash.trim()) {
      return fromHash.trim();
    }
  }

  const queryParams = new URLSearchParams(window.location.search || '');
  const fromQuery = queryParams.get('token');
  return fromQuery && fromQuery.trim() ? fromQuery.trim() : null;
}

export function ImpersonatePage() {
  const { loginWithToken } = useAuth();
  const { tenant } = useTenant();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const token = extractTokenFromLocation();

    if (typeof window !== 'undefined' && window.location.hash) {
      const cleanUrl = `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, '', cleanUrl);
    }

    if (!token) {
      setError('No impersonation session token was provided.');
      return () => {
        cancelled = true;
      };
    }

    loginWithToken(token)
      .then(() => {
        if (!cancelled) {
          navigate('/dashboard', { replace: true });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to initialize Super Admin session.',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loginWithToken, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-900">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        {error ? (
          <>
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h1 className="text-sm font-bold text-slate-900">
              Super Admin Session Failed
            </h1>
            <p className="mt-1.5 text-xs text-slate-600">{error}</p>
            <div className="mt-4">
              <Link
                to="/login"
                className="inline-flex items-center justify-center rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Go to Portal Login
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h1 className="text-sm font-bold text-slate-900">
              Initializing Super Admin Session
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Authenticating scoped University Admin access for{' '}
              <strong>{tenant?.shortName || tenant?.name || 'Portal'}</strong>...
            </p>
            <div className="mt-4 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-fuchsia-600" />
              <span>Preparing workspace...</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
