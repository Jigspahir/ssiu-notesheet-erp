import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTenant } from '../../context/TenantContext';
import { profileApi } from './profile.api';

const INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500';

export function SelfPasswordChangeCard() {
  const { user } = useAuth();
  const { tenant } = useTenant();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isImpersonated = Boolean(user?.impersonatedBy);
  const allowSelfChange =
    isSuperAdmin || (tenant?.allowSelfPasswordChange ?? true);
  const blockedByPolicy = !allowSelfChange;
  const formDisabled = blockedByPolicy || isImpersonated || saving;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (blockedByPolicy || isImpersonated) return;

    if (!currentPassword) {
      setError('Current password is required.');
      return;
    }
    if (newPassword.trim().length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      const res = await profileApi.changeOwnPassword({
        currentPassword,
        newPassword,
      });
      setSuccess(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update password.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <div className="flex items-center gap-1.5">
          <KeyRound className="h-4 w-4 text-blue-600" />
          <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
            Password &amp; Account Security
          </h2>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] font-semibold ${
            blockedByPolicy
              ? 'border border-amber-200 bg-amber-50 text-amber-800'
              : 'border border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {blockedByPolicy ? (
            <>
              <Lock className="h-3 w-3" />
              Admin Reset Only
            </>
          ) : (
            'Self-Service Enabled'
          )}
        </span>
      </div>

      {blockedByPolicy && (
        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>
            Self-service password changes are disabled by your university security policy. Please contact your{' '}
            <strong>University Administrator</strong> or{' '}
            <strong>Platform Super Admin</strong> to reset your password.
          </span>
        </div>
      )}

      {!blockedByPolicy && isImpersonated && (
        <div className="flex items-start gap-2 rounded-md border border-fuchsia-200 bg-fuchsia-50 px-3 py-2 text-xs text-fuchsia-900">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fuchsia-700" />
          <span>
            Password updates are disabled inside an impersonated Super Admin session. Use Password Reset from the Master SaaS Console instead.
          </span>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
      >
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
            Current Password
          </label>
          <div className="relative">
            <input
              type={showCurrent ? 'text' : 'password'}
              disabled={formDisabled}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
              className={INPUT_CLASS}
            />
            <button
              type="button"
              disabled={formDisabled}
              onClick={() => setShowCurrent((v) => !v)}
              className="absolute inset-y-0 right-2 flex items-center text-slate-400 hover:text-slate-600 disabled:opacity-40"
              aria-label={showCurrent ? 'Hide password' : 'Show password'}
            >
              {showCurrent ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
            New Password (min 8 chars)
          </label>
          <div className="relative">
            <input
              type={showNew ? 'text' : 'password'}
              disabled={formDisabled}
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className={INPUT_CLASS}
            />
            <button
              type="button"
              disabled={formDisabled}
              onClick={() => setShowNew((v) => !v)}
              className="absolute inset-y-0 right-2 flex items-center text-slate-400 hover:text-slate-600 disabled:opacity-40"
              aria-label={showNew ? 'Hide password' : 'Show password'}
            >
              {showNew ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-700">
            Confirm New Password
          </label>
          <input
            type={showNew ? 'text' : 'password'}
            disabled={formDisabled}
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>

        <div className="flex items-center justify-between gap-2 sm:col-span-3">
          <p className="text-[11px] text-slate-500">
            Every password change is logged in security audit history.
          </p>
          <button
            type="submit"
            disabled={formDisabled}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {saving ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </section>
  );
}
