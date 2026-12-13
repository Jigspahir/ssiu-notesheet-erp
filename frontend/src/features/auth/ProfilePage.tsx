import {
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardEdit,
  Loader2,
  Mail,
  Send,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ROLE_LABELS } from '../../constants/notesheet.constants';
import { Badge, Modal } from '../../shared/components';
import { formatDateTime } from '../../utils/formatters';
import { ACCESS_SCOPE_LABELS } from '../../utils/permissions';
import {
  PROFILE_CHANGE_CATEGORY_LABELS,
  PROFILE_CHANGE_STATUS_META,
  profileApi,
  type MyProfileChangeRequestItem,
  type MyProfileData,
  type ProfileChangeRequestCategory,
} from './profile.api';

const INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none';

const CATEGORIES: ProfileChangeRequestCategory[] = [
  'PERSONAL_DETAILS',
  'ORGANIZATIONAL_UNIT',
  'ROLE_SCOPE',
  'CONTACT_INFO',
  'OTHER',
];

export function ProfilePage() {
  const [profile, setProfile] = useState<MyProfileData | null>(null);
  const [requests, setRequests] = useState<MyProfileChangeRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Request Update modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [category, setCategory] =
    useState<ProfileChangeRequestCategory>('ORGANIZATIONAL_UNIT');
  const [requestedDetails, setRequestedDetails] = useState('');
  const [reason, setReason] = useState('');

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await profileApi.getMyProfile();
      setProfile(res.profile);
      setRequests(res.changeRequests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load profile');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleSubmitRequest = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (requestedDetails.trim().length < 3 || reason.trim().length < 3) {
      setFormError('Please provide both requested change details and a reason.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await profileApi.createChangeRequest({
        requestCategory: category,
        requestedDetails: requestedDetails.trim(),
        reason: reason.trim(),
      });
      setRequests((prev) => [created, ...prev]);
      setModalOpen(false);
      setRequestedDetails('');
      setReason('');
      setNotice(
        'Your profile / assignment update request has been sent to the ERP Administrator and logged in audit history.',
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to submit change request',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-xs text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
        Loading your profile...
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
        {error ?? 'Profile unavailable'}
      </div>
    );
  }

  const roleCode = profile.role?.code ?? 'FACULTY';
  const scopeMeta = ACCESS_SCOPE_LABELS[profile.accessScope];

  return (
    <div className="space-y-3.5">
      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Top Profile Banner */}
      <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600">
            <UserCircle2 className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-bold text-slate-900">
                {profile.fullName}
              </h1>
              <Badge tone="indigo" size="xs" rounded="md">
                <ShieldCheck className="h-3 w-3" />
                {ROLE_LABELS[roleCode]}
              </Badge>
              <Badge
                tone={profile.isActive ? 'emerald' : 'rose'}
                size="xs"
                rounded="md"
              >
                {profile.isActive ? 'Active Account' : 'Inactive'}
              </Badge>
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
              <Mail className="h-3.5 w-3.5" />
              <span>{profile.email}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setModalOpen(true);
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700"
        >
          <ClipboardEdit className="h-3.5 w-3.5" />
          Request Update from Admin
        </button>
      </section>

      {/* Profile & Organizational Assignment Cards */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        <section className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2">
            <UserCircle2 className="h-4 w-4 text-blue-600" />
            <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
              Identity &amp; Account Information
            </h2>
          </div>

          <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
            <div>
              <dt className="text-[11px] text-slate-500">Full Name</dt>
              <dd className="font-semibold text-slate-900">
                {profile.fullName}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">Official Email</dt>
              <dd className="truncate font-medium text-slate-800">
                {profile.email}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">Employee Code</dt>
              <dd className="font-mono font-medium text-slate-800">
                {profile.employeeCode || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">ERP Role</dt>
              <dd className="font-semibold text-slate-900">
                {profile.role?.name ?? ROLE_LABELS[roleCode]}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">Designation</dt>
              <dd className="font-medium text-slate-800">
                {profile.designation || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">Last Login</dt>
              <dd className="text-slate-700 tabular-nums">
                {profile.lastLoginAt ? formatDateTime(profile.lastLoginAt) : '—'}
              </dd>
            </div>
          </dl>
        </section>

        <section className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2">
            <Building2 className="h-4 w-4 text-indigo-600" />
            <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
              Organizational Assignment &amp; Scope
            </h2>
          </div>

          <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
            <div>
              <dt className="text-[11px] text-slate-500">University</dt>
              <dd className="font-semibold text-slate-900">
                {profile.university
                  ? `${profile.university.code} — ${profile.university.name}`
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">Access Scope</dt>
              <dd className="mt-0.5">
                <Badge tone="blue" size="xs" rounded="md">
                  {scopeMeta?.label ?? profile.accessScope}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">Assigned Institute</dt>
              <dd className="font-medium text-slate-800">
                {profile.institute
                  ? `${profile.institute.code} — ${profile.institute.name}`
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">Assigned Department</dt>
              <dd className="font-medium text-slate-800">
                {profile.department
                  ? `${profile.department.code} — ${profile.department.name}`
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-slate-500">
                Assigned Office / Branch
              </dt>
              <dd className="font-medium text-slate-800">
                {profile.office
                  ? `${profile.office.code} — ${profile.office.name}`
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-[11px] text-slate-500">
                <CalendarClock className="h-3 w-3" />
                Assignment Effective From
              </dt>
              <dd className="font-mono text-[11px] font-medium text-slate-800">
                {profile.assignmentEffectiveFrom
                  ? formatDateTime(profile.assignmentEffectiveFrom)
                  : '—'}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Submitted Change Requests */}
      <section className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
          <div>
            <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
              Profile &amp; Assignment Change Requests
            </h2>
            <p className="text-[11px] text-slate-500">
              Updates to your role, organizational unit, or employee details are
              reviewed and applied strictly by the ERP Administrator.
            </p>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            {requests.length} {requests.length === 1 ? 'request' : 'requests'}
          </span>
        </div>

        {requests.length === 0 ? (
          <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
            No change requests submitted yet. Use &ldquo;Request Update from
            Admin&rdquo; if your department, office, or profile details need
            updating.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
            {requests.map((req) => {
              const statusMeta = PROFILE_CHANGE_STATUS_META[req.status];
              return (
                <div
                  key={req.id}
                  className="flex flex-col gap-1.5 px-3 py-2.5 text-xs sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="slate" size="xs" rounded="md">
                        {PROFILE_CHANGE_CATEGORY_LABELS[req.requestCategory]}
                      </Badge>
                      <Badge
                        tone={statusMeta.tone}
                        size="xs"
                        rounded="md"
                      >
                        {statusMeta.label}
                      </Badge>
                    </div>
                    <p className="font-medium text-slate-900">
                      {req.requestedDetails}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-500">
                        Reason:
                      </span>{' '}
                      {req.reason}
                    </p>
                    {req.adminNotes && (
                      <p className="text-[11px] text-blue-700">
                        <span className="font-semibold">Admin Note:</span>{' '}
                        {req.adminNotes}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-[10.5px] text-slate-400 tabular-nums sm:text-right">
                    <p>Submitted {formatDateTime(req.createdAt)}</p>
                    {req.reviewedAt && (
                      <p>Reviewed {formatDateTime(req.reviewedAt)}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Request Update Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !submitting && setModalOpen(false)}
        title="Request Profile / Assignment Update"
        subtitle="Submitted requests are sent to the ERP System Administrator and logged in audit history."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="profile-change-request-form"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </>
        }
      >
        <form
          id="profile-change-request-form"
          onSubmit={handleSubmitRequest}
          className="space-y-3"
        >
          {formError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
              Request Category *
            </label>
            <select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as ProfileChangeRequestCategory)
              }
              className={INPUT_CLASS}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {PROFILE_CHANGE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
              What needs to be updated? *
            </label>
            <textarea
              required
              rows={3}
              maxLength={1500}
              value={requestedDetails}
              onChange={(e) => setRequestedDetails(e.target.value)}
              placeholder="e.g. Transfer department from CSE to IT, or add Employee Code SSIU-FAC-014"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
              Reason / Justification *
            </label>
            <textarea
              required
              rows={2}
              maxLength={1500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Official department reassignment effective this semester"
              className={INPUT_CLASS}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
