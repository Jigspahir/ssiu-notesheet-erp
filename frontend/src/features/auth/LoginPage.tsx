import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import loginBg from '../../assets/v2-login-bg.jpg';
import { TenantLogo } from '../../components/TenantLogo';
import { useAuth } from '../../context/AuthContext';
import { useTenant } from '../../context/TenantContext';
import { isPlatformMasterAdminHost } from '../../utils/tenant';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ENROLLMENT_PATTERN = /^[A-Za-z0-9/_-]{3,50}$/;

export function LoginPage() {
  const { tenant } = useTenant();
  const isMasterAdminHost = isPlatformMasterAdminHost();
  const {
    user,
    isAuthenticated,
    isLoading,
    login,
    sessionNotice,
    clearSessionNotice,
  } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotNotice, setForgotNotice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [slowStatus, setSlowStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});

  if (!isLoading && isAuthenticated) {
    return (
      <Navigate
        to={
          user?.role === 'STUDENT'
            ? '/student/dashboard'
            : user?.role === 'SUPER_ADMIN'
              ? '/admin/tenants'
              : '/dashboard'
        }
        replace
      />
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setForgotNotice(false);
    clearSessionNotice();

    const trimmedIdentifier = email.trim();
    const nextFieldErrors: { email?: string; password?: string } = {};
    if (!trimmedIdentifier) {
      nextFieldErrors.email =
        'Please enter your official email or enrollment number.';
    } else if (trimmedIdentifier.includes('@')) {
      if (!EMAIL_PATTERN.test(trimmedIdentifier)) {
        nextFieldErrors.email = 'Enter a valid official email address.';
      }
    } else if (!ENROLLMENT_PATTERN.test(trimmedIdentifier)) {
      nextFieldErrors.email =
        'Enter a valid email address or enrollment number.';
    }
    if (!password) {
      nextFieldErrors.password = 'Please enter your password.';
    }

    if (nextFieldErrors.email || nextFieldErrors.password) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    setSlowStatus(null);
    try {
      const loggedInUser = await login(trimmedIdentifier, password, undefined, {
        onSlowRequest: () =>
          setSlowStatus('Waking up backend server... Please wait a moment.'),
        onRetrying: (attempt, maxRetries) =>
          setSlowStatus(
            `Waking up backend server... (retrying ${attempt}/${maxRetries})`,
          ),
      });
      setPassword('');
      navigate(
        loggedInUser.role === 'STUDENT'
          ? '/student/dashboard'
          : loggedInUser.role === 'SUPER_ADMIN'
            ? '/admin/tenants'
            : '/dashboard',
        { replace: true },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
      setSlowStatus(null);
    }
  };

  const useCampusBackdrop =
    !isMasterAdminHost && (!tenant || tenant.slug === 'ssiu');

  return (
    <div
      className={`relative flex min-h-screen w-full flex-col justify-between overflow-x-hidden ${
        useCampusBackdrop
          ? 'bg-cover bg-center'
          : isMasterAdminHost
            ? 'bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950'
            : 'bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950'
      }`}
      style={useCampusBackdrop ? { backgroundImage: `url(${loginBg})` } : undefined}
    >
      {/* Subtle overlay for legibility */}
      <div
        aria-hidden="true"
        className={
          useCampusBackdrop
            ? 'pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/50 to-slate-950/80'
            : 'pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(59,130,246,0.16),_transparent_60%)]'
        }
      />

      {/* Main centered portal layout */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 pt-10 pb-10 sm:px-6 sm:py-12">
        {/* Top University Title */}
        <header className="mb-16 max-w-2xl px-2 text-center sm:mb-20">
          <h1 className="text-base leading-snug font-extrabold tracking-wider text-white uppercase drop-shadow-md sm:text-xl md:text-2xl">
            {isMasterAdminHost
              ? 'JAY MURLIDHAR GROUP'
              : (
                  tenant?.name ?? 'SWARRNIM STARTUP & INNOVATION UNIVERSITY'
                ).toUpperCase()}
          </h1>
          <p className="mt-1.5 text-xs font-medium tracking-wide text-slate-100/90 drop-shadow sm:text-sm">
            {isMasterAdminHost
              ? 'Master SaaS Platform Administration'
              : (tenant?.tagline ??
                (tenant?.slug === 'ssiu' || !tenant
                  ? "India's First Startup University"
                  : 'Official University ERP Portal'))}
          </p>
        </header>

        {/* Centered Frosted-Glass Sign-In Card */}
        <div className="relative w-full max-w-md rounded-2xl border border-white/20 bg-slate-900/65 px-5 pt-14 pb-7 text-white shadow-2xl backdrop-blur-md sm:px-8">
          {/* Overlapping University / Platform logo container */}
          {isMasterAdminHost ? (
            <div className="absolute -top-9 left-1/2 flex h-18 w-44 -translate-x-1/2 items-center justify-center overflow-hidden rounded-2xl border border-white/70 bg-white/95 px-3.5 py-2 shadow-xl ring-4 ring-slate-950/35 sm:-top-10 sm:h-20 sm:w-52">
              <TenantLogo
                tenant={tenant}
                variant="wide"
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div className="absolute -top-10 left-1/2 flex h-20 w-20 -translate-x-1/2 items-center justify-center overflow-hidden rounded-full border-2 border-white/40 bg-white p-1.5 shadow-xl ring-4 ring-slate-950/35">
              <TenantLogo
                tenant={tenant}
                variant="square"
                className="h-full w-full rounded-full object-contain"
              />
            </div>
          )}

          <div className="mb-5 text-center">
            <h2 className="text-base font-extrabold tracking-wider text-white uppercase sm:text-lg">
              {isMasterAdminHost
                ? 'MASTER SAAS PORTAL'
                : 'UNIVERSITY ERP PORTAL'}
            </h2>
          </div>

          {(error || sessionNotice) && (
            <div
              role="alert"
              className={`mb-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                error
                  ? 'border-rose-400/40 bg-rose-500/20 text-rose-100'
                  : 'border-amber-400/40 bg-amber-500/20 text-amber-100'
              }`}
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error ?? sessionNotice}</span>
            </div>
          )}

          {forgotNotice && (
            <div className="mb-4 rounded-xl border border-sky-300/35 bg-sky-500/20 px-3.5 py-2.5 text-xs font-medium text-sky-100">
              {isMasterAdminHost
                ? 'Super Admin credentials are managed via platform environment settings (SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD).'
                : 'Please contact your University ERP Administrator to reset your account password.'}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-semibold text-slate-100"
              >
                {isMasterAdminHost
                  ? 'Super Admin Email'
                  : 'Official Email or Enrollment No.'}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
                <input
                  id="login-email"
                  type="text"
                  required
                  disabled={submitting}
                  autoComplete="username"
                  placeholder={
                    isMasterAdminHost
                      ? 'name@gmail.com or admin email'
                      : tenant?.slug && tenant.slug !== 'ssiu'
                        ? `name@${tenant.slug}.edu.in or Enrollment No.`
                        : 'name@swarrnim.edu.in or Enrollment No.'
                  }
                  value={email}
                  aria-invalid={Boolean(fieldErrors.email)}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }
                    if (error) setError(null);
                  }}
                  className={`w-full rounded-xl border bg-white/95 py-2 pr-3.5 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:outline-none disabled:opacity-75 ${
                    fieldErrors.email
                      ? 'border-rose-400 focus:border-rose-400 focus:ring-rose-400/35'
                      : isMasterAdminHost
                        ? 'border-white/30 focus:border-fuchsia-400 focus:ring-fuchsia-400/35'
                        : 'border-white/30 focus:border-blue-400 focus:ring-blue-400/35'
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <p className="mt-1 text-[11px] font-medium text-rose-300">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-100"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setForgotNotice((prev) => !prev)}
                  className={`text-[11px] font-medium transition hover:underline focus:outline-none ${
                    isMasterAdminHost
                      ? 'text-cyan-300 hover:text-cyan-200'
                      : 'text-blue-300 hover:text-blue-200'
                  }`}
                >
                  Forgot your password?
                </button>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  disabled={submitting}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  aria-invalid={Boolean(fieldErrors.password)}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        password: undefined,
                      }));
                    }
                    if (error) setError(null);
                  }}
                  className={`w-full rounded-xl border bg-white/95 py-2 pr-10 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:outline-none disabled:opacity-75 ${
                    fieldErrors.password
                      ? 'border-rose-400 focus:border-rose-400 focus:ring-rose-400/35'
                      : isMasterAdminHost
                        ? 'border-white/30 focus:border-fuchsia-400 focus:ring-fuchsia-400/35'
                        : 'border-white/30 focus:border-blue-400 focus:ring-blue-400/35'
                  }`}
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 focus:outline-none disabled:opacity-50"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="mt-1 text-[11px] font-medium text-rose-300">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
              className={`mt-1 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition disabled:cursor-not-allowed disabled:opacity-65 ${
                isMasterAdminHost
                  ? 'bg-blue-700 shadow-indigo-950/40 hover:bg-blue-600 focus-visible:ring-2 focus-visible:ring-fuchsia-400 focus-visible:outline-none'
                  : 'bg-blue-600 shadow-blue-900/30 hover:bg-blue-500'
              }`}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
            {submitting && slowStatus && (
              <p className="text-center text-[11px] font-medium text-amber-200/95">
                {slowStatus}
              </p>
            )}
          </form>
        </div>
      </main>

      {/* Slim Dark Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-slate-950/75 px-4 py-2.5 text-center text-[11px] font-medium text-slate-300 backdrop-blur-sm">
        {isMasterAdminHost
          ? '© Jay Murlidhar Group · Master SaaS Platform'
          : `© ${tenant?.name ?? 'Swarrnim Startup & Innovation University'} · Official ERP Portal`}
      </footer>
    </div>
  );
}
