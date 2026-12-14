import {
  CheckCircle2,
  FileSearch,
  History,
  IndianRupee,
  Loader2,
  Lock,
  LogIn,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { TenantLogo } from '../../../components/TenantLogo';
import { useTenant } from '../../../context/TenantContext';
import {
  BUDGET_STATUS_OPTIONS,
  HISTORY_ACTION_LABELS,
  ROLE_LABELS,
} from '../../../constants/notesheet.constants';
import { useAuth } from '../../../context/AuthContext';
import {
  Badge,
  DataGrid,
  PriorityBadge,
  StatusBadge,
  type DataGridColumn,
} from '../../../shared/components';
import type {
  ApprovalBlockStatus,
  BudgetStatus,
  NotesheetVerificationSummary,
  VerificationApprovalBlock,
} from '../../../types/notesheet.types';
import {
  formatCurrencyINR,
  formatDateTime,
  numberToIndianWords,
} from '../../../utils/formatters';
import { notesheetsApi } from '../api/notesheets.api';

const BUDGET_STATUS_LABEL_MAP: Record<BudgetStatus, string> =
  BUDGET_STATUS_OPTIONS.reduce(
    (acc, item) => {
      acc[item.value] = item.label;
      return acc;
    },
    {} as Record<BudgetStatus, string>,
  );

function formatVerifyBudgetStatus(status: BudgetStatus): string {
  if (status === 'APPROVED') return 'Approved';
  if (status === 'REJECTED') return 'Rejected';
  return BUDGET_STATUS_LABEL_MAP[status] ?? status;
}

function normalizeAuthorityName(name: string): string {
  return name.replace(/\bRegitrar\b/gi, 'Registrar');
}

const BLOCK_STATUS_TONE: Record<
  ApprovalBlockStatus,
  'emerald' | 'amber' | 'rose' | 'slate'
> = {
  SIGNED: 'emerald',
  ON_HOLD: 'amber',
  RETURNED: 'amber',
  REJECTED: 'rose',
  PENDING: 'slate',
  SKIPPED: 'slate',
};

function getVerificationStageSummary(
  summary: NotesheetVerificationSummary,
): string {
  if (summary.status === 'APPROVED' || summary.status === 'COMPLETED') {
    return 'Sanctioned (VP) -> R.O Office Follow-Up';
  }
  const activeBlock =
    summary.approvalSummary.find((b) => b.status === 'ON_HOLD') ??
    summary.approvalSummary.find((b) => b.status === 'PENDING');
  if (activeBlock) {
    return `${activeBlock.title} (${activeBlock.role})`;
  }
  const lastActed = [...summary.approvalSummary]
    .reverse()
    .find((b) => b.status !== 'SKIPPED');
  return lastActed ? `${lastActed.title} (${lastActed.role})` : '—';
}

export function NotesheetVerifyPage() {
  const { tenant } = useTenant();
  const { code: routeCode } = useParams<{ code: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeCode = (searchParams.get('code') ?? routeCode ?? '').trim();

  const [queryCode, setQueryCode] = useState(activeCode);
  const [validationHint, setValidationHint] = useState<string | null>(null);
  const [result, setResult] = useState<NotesheetVerificationSummary | null>(
    null,
  );
  const [loading, setLoading] = useState(Boolean(activeCode));
  const [error, setError] = useState<string | null>(null);
  const [paymentRefInput, setPaymentRefInput] = useState('');
  const [paymentNotesInput, setPaymentNotesInput] = useState('');
  const [recordingPayment, setRecordingPayment] = useState(false);
  const [paymentActionError, setPaymentActionError] = useState<string | null>(null);
  const [paymentSuccessMsg, setPaymentSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setQueryCode(activeCode);
    setValidationHint(null);
    if (!activeCode) {
      setResult(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setPaymentActionError(null);
    setPaymentSuccessMsg(null);

    notesheetsApi
      .verifyByCode(activeCode)
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setResult(null);
          setError(
            err instanceof Error
              ? err.message
              : 'No official notesheet record matched that identifier.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeCode, isAuthenticated]);

  const handleLookup = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = queryCode.trim();
    if (!trimmed) {
      setValidationHint(
        'Enter a Verification ID, Outward Number, or R.O Inward Number.',
      );
      inputRef.current?.focus();
      return;
    }
    setValidationHint(null);
    navigate(`/verify?code=${encodeURIComponent(trimmed)}`);
  };

  const trailColumns = useMemo<Array<DataGridColumn<VerificationApprovalBlock>>>(
    () => [
      {
        key: 'stepNumber',
        header: '#',
        align: 'center',
        className: 'w-10 text-slate-500 tabular-nums',
        render: (row) => row.stepNumber,
      },
      {
        key: 'title',
        header: 'Approval Stage',
        render: (row) => (
          <span className="font-semibold text-slate-900">{row.title}</span>
        ),
      },
      {
        key: 'role',
        header: 'Role',
        render: (row) => (
          <span className="text-slate-700" title={ROLE_LABELS[row.role]}>
            {row.role}
          </span>
        ),
      },
      {
        key: 'actorName',
        header: 'Authority',
        render: (row) =>
          row.actorName ? (
            <span className="text-slate-800">
              {normalizeAuthorityName(row.actorName)}
            </span>
          ) : (
            <span className="text-slate-400">—</span>
          ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (row) => (
          <Badge tone={BLOCK_STATUS_TONE[row.status]} size="xs" rounded="md">
            {row.status}
          </Badge>
        ),
      },
      {
        key: 'version',
        header: 'Version',
        align: 'center',
        render: (row) =>
          row.version ? (
            <Badge tone="indigo" size="xs" rounded="md">
              v{row.version}
            </Badge>
          ) : (
            <span className="text-slate-400">—</span>
          ),
      },
      {
        key: 'actedAt',
        header: 'Action Date',
        className: 'tabular-nums text-slate-600',
        render: (row) => (row.actedAt ? formatDateTime(row.actedAt) : '—'),
      },
      {
        key: 'signatureTag',
        header: 'Verification Tag',
        render: (row) =>
          row.signatureTag ? (
            <span className="font-mono text-[11px] font-semibold text-emerald-700">
              {row.signatureTag}
            </span>
          ) : (
            <span className="text-slate-400">—</span>
          ),
      },
      {
        key: 'revisionNote',
        header: 'Revision / Note',
        render: (row) =>
          row.revisionNote ? (
            <span
              className="block max-w-[230px] truncate text-[11.5px] font-medium text-amber-800"
              title={row.revisionNote}
            >
              {row.revisionNote}
            </span>
          ) : (
            <span className="text-slate-400">—</span>
          ),
      },
    ],
    [],
  );

  const content = (
    <div className="space-y-3">
      {/* Compact Search Header Card */}
      <section className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-blue-100 bg-blue-50 text-blue-600">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900">
                Official Notesheet Verification
              </h1>
              <p className="text-[11.5px] text-slate-500">
                Verify authenticity by Verification ID, Outward Number, or R.O
                Inward Number.
              </p>
            </div>
          </div>

          {!isAuthenticated && (
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <LogIn className="h-3.5 w-3.5" />
              ERP Sign In
            </Link>
          )}
        </div>

        <form
          onSubmit={handleLookup}
          className="mt-2.5 flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={queryCode}
              onChange={(e) => {
                setQueryCode(e.target.value);
                if (validationHint) setValidationHint(null);
              }}
              placeholder="Enter Verification ID, Outward No. (e.g. SSCIT-NOTESHEET-1226-001), or R.O Inward No."
              aria-label="Verification ID, Outward Number, or R.O Inward Number"
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:bg-blue-400"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSearch className="h-3.5 w-3.5" />
            )}
            Verify Document
          </button>
        </form>

        {validationHint && (
          <p className="mt-1.5 text-[11px] font-medium text-amber-700">
            {validationHint}
          </p>
        )}
      </section>

      {/* Compact Empty / Ready State */}
      {!activeCode && !loading && !error && !result && (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-5 text-center shadow-2xs">
          <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-500">
            <FileSearch className="h-4 w-4" />
          </div>
          <p className="mt-2 text-[13px] font-semibold text-slate-800">
            Ready to Verify an Official Notesheet
          </p>
          <p className="mx-auto mt-0.5 max-w-md text-xs text-slate-500">
            Scan the QR code printed on any Official Notesheet PDF or enter its
            Outward Number, R.O Inward Number, or Verification ID above.
          </p>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="flex items-center justify-center rounded-lg border border-slate-200 bg-white py-8 text-xs text-slate-600 shadow-2xs">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          Verifying official document record...
        </div>
      )}

      {/* Error / Not Found State */}
      {error && !loading && (
        <div className="rounded-lg border border-rose-200 bg-white p-3.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-100 pb-2.5">
            <div className="flex items-center gap-2 text-rose-700">
              <XCircle className="h-4 w-4 shrink-0" />
              <span className="text-[13px] font-bold">
                Verification Failed — Record Not Found
              </span>
            </div>
            <Badge tone="rose" size="xs" rounded="md">
              Not Found
            </Badge>
          </div>
          <p className="mt-2.5 text-xs text-slate-700">{error}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            Draft notesheets are not assigned an official Verification ID until
            submitted. Double-check the code and try again.
          </p>
        </div>
      )}

      {/* Verified Result Panel */}
      {result && !loading && (
        <div className="space-y-3 rounded-lg border border-emerald-200 bg-white p-3.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-bold text-emerald-950">
                    Verified Official Record
                  </span>
                  <Badge tone="emerald" size="xs" rounded="md">
                    Authentic Electronic Record
                  </Badge>
                </div>
                <p className="mt-0.5 text-[11.5px] text-emerald-800">
                  {result.university.name}
                  {result.institute ? ` · ${result.institute.name}` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {result.visibility !== 'NORMAL' && (
                <Badge
                  tone={result.isConfidentialProtected ? 'amber' : 'indigo'}
                  size="xs"
                  rounded="md"
                >
                  {result.isConfidentialProtected
                    ? `${result.visibility} (Protected)`
                    : `${result.visibility} (Authorized)`}
                </Badge>
              )}
              <Badge tone="indigo" size="xs" rounded="md">
                v{result.version}
              </Badge>
              <PriorityBadge priority={result.priority} size="xs" />
              <StatusBadge status={result.status} size="xs" />
            </div>
          </div>

          {/* Subject Banner */}
          <div className="rounded-md border border-slate-200 bg-slate-50/50 px-3 py-2">
            <span className="block text-[10.5px] font-bold tracking-wider text-slate-500 uppercase">
              Subject
            </span>
            <p className="mt-0.5 text-[13px] font-semibold text-slate-900">
              {result.subject}
            </p>
          </div>

          {/* Compact Structured Metadata Grid */}
          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="bg-white px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Outward Number
              </span>
              <strong className="mt-0.5 block font-mono text-blue-700">
                {result.outwardNumber ?? '—'}
              </strong>
            </div>
            <div className="bg-white px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                R.O Inward Number
              </span>
              <strong className="mt-0.5 block font-mono text-purple-700">
                {result.inwardNumber ?? 'Not Assigned'}
              </strong>
            </div>
            <div className="bg-white px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Verification ID
              </span>
              <strong className="mt-0.5 block font-mono text-slate-900">
                {result.verificationCode}
              </strong>
            </div>
            <div className="bg-white px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Document Version
              </span>
              <strong className="mt-0.5 block text-slate-900">
                v{result.version}
              </strong>
            </div>
            <div className="bg-white px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Institute / Department
              </span>
              <strong className="mt-0.5 block text-slate-900">
                {result.institute ? `${result.institute.code} — ` : ''}
                {result.department.name}
              </strong>
            </div>
            <div className="bg-white px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Current Stage / Role
              </span>
              <strong className="mt-0.5 block text-slate-900">
                {getVerificationStageSummary(result)}
              </strong>
            </div>
            <div className="bg-white px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Initiated By
              </span>
              <strong className="mt-0.5 block text-slate-900">
                {result.initiator.fullName}
              </strong>
            </div>
            <div className="bg-white px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Submitted / Completed
              </span>
              <strong className="mt-0.5 block text-[11.5px] text-slate-900 tabular-nums">
                {formatDateTime(result.submittedAt)}
                {result.completedAt
                  ? ` · ${formatDateTime(result.completedAt)}`
                  : ''}
              </strong>
            </div>
          </div>

          {/* Financial Sanction Verification */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                <IndianRupee className="h-3.5 w-3.5 text-emerald-600" />
                Financial Sanction Verification
              </h2>
              {result.financialVerification.hasFinancialExpenditure && (
                <div className="flex items-center gap-1.5">
                  {result.financialVerification.isLocked ? (
                    <Badge tone="emerald" size="xs" rounded="md">
                      <Lock className="mr-1 inline h-3 w-3" />
                      Locked · Final VP Sanction
                    </Badge>
                  ) : (
                    <Badge tone="amber" size="xs" rounded="md">
                      Pending Vice President Final Sanction
                    </Badge>
                  )}
                </div>
              )}
            </div>

            {!result.financialVerification.hasFinancialExpenditure ? (
              <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
                Non-Financial Notesheet — No financial expenditure requested.
              </div>
            ) : result.financialVerification.isProtected ? (
              <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Financial figures are protected for this {result.visibility.toLowerCase()} record. Sign in with authorized ERP access to verify amounts.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-md border border-slate-200 bg-slate-50/60 px-3 py-2">
                  <span className="block text-[10.5px] font-medium text-slate-500">
                    Requested Amount (v1)
                  </span>
                  <strong className="mt-0.5 block text-sm font-bold text-slate-900 tabular-nums">
                    {formatCurrencyINR(
                      result.financialVerification.originalRequestedAmount,
                    )}
                  </strong>
                </div>

                <div
                  className={`rounded-md border px-3 py-2 ${
                    result.financialVerification.hasRevisedAmount
                      ? 'border-blue-200 bg-blue-50/50'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <span className="block text-[10.5px] font-medium text-slate-500">
                    Revised / Endorsed Amount
                  </span>
                  <strong className="mt-0.5 block text-sm font-bold text-slate-900 tabular-nums">
                    {result.financialVerification.hasRevisedAmount
                      ? formatCurrencyINR(
                          result.financialVerification.revisedAmount,
                        )
                      : 'No Revision'}
                  </strong>
                  {result.financialVerification.hasRevisedAmount &&
                    result.financialVerification.revisedByRole && (
                      <span className="mt-0.5 block text-[10.5px] font-medium text-blue-700">
                        {result.financialVerification.revisedByRole}
                        {result.financialVerification.revisedVersion
                          ? ` · v${result.financialVerification.revisedVersion}`
                          : ''}
                      </span>
                    )}
                </div>

                <div
                  className={`rounded-md border px-3 py-2 ${
                    result.financialVerification.isFinalSanctioned
                      ? 'border-emerald-300 bg-emerald-50/70'
                      : 'border-amber-200 bg-amber-50/50'
                  }`}
                >
                  <span className="block text-[10.5px] font-medium text-slate-600">
                    Final Sanctioned Amount (VP)
                  </span>
                  <strong
                    className={`mt-0.5 block text-sm font-extrabold tabular-nums ${
                      result.financialVerification.isFinalSanctioned
                        ? 'text-emerald-800'
                        : 'text-amber-800'
                    }`}
                  >
                    {result.financialVerification.isFinalSanctioned
                      ? formatCurrencyINR(
                          result.financialVerification.finalSanctionedAmount,
                        )
                      : 'Pending VP Sanction'}
                  </strong>
                  <span className="mt-0.5 block text-[10.5px] font-medium text-slate-600">
                    {result.financialVerification.isLocked &&
                    result.financialVerification.finalSanctionedAmount !== null
                      ? numberToIndianWords(
                          result.financialVerification.finalSanctionedAmount,
                        )
                      : 'Unlocked until VP sanction'}
                  </span>
                </div>

                <div className="rounded-md border border-slate-200 bg-slate-50/60 px-3 py-2">
                  <span className="block text-[10.5px] font-medium text-slate-500">
                    Accounts Payment Status
                  </span>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {result.financialVerification.paymentStatus === 'PAID' ? (
                      <Badge tone="emerald" size="xs" rounded="md">
                        Paid
                      </Badge>
                    ) : result.financialVerification.paymentStatus ===
                      'PENDING_PAYMENT' ? (
                      <Badge tone="amber" size="xs" rounded="md">
                        Pending Payment
                      </Badge>
                    ) : (
                      <Badge tone="slate" size="xs" rounded="md">
                        {result.financialVerification.isFinalSanctioned
                          ? 'Not Recorded'
                          : 'Awaiting Sanction'}
                      </Badge>
                    )}
                  </div>
                  {result.financialVerification.paymentStatus === 'PAID' &&
                    result.financialVerification.paymentReference && (
                      <span className="mt-1 block font-mono text-[10.5px] font-semibold text-emerald-800">
                        Ref: {result.financialVerification.paymentReference}
                      </span>
                    )}
                  {result.financialVerification.paidAt && (
                    <span className="mt-0.5 block text-[10px] text-slate-500">
                      {formatDateTime(result.financialVerification.paidAt)}
                      {result.financialVerification.paidByName
                        ? ` · ${result.financialVerification.paidByName}`
                        : ''}
                    </span>
                  )}
                </div>

                {(() => {
                  const fv = result.financialVerification;
                  const particulars = fv.itemParticulars ?? [];
                  const itemsTotal = particulars.reduce(
                    (sum, item) => sum + Number(item.amount || 0),
                    0,
                  );
                  const purposeSummary =
                    fv.expensePurpose?.trim() ||
                    (particulars.length === 0
                      ? fv.workPurpose?.trim() || result.subject
                      : null);
                  const budgetLabel = formatVerifyBudgetStatus(fv.budgetStatus);
                  const hasMetaTags = Boolean(
                    fv.budgetHead?.trim() ||
                      fv.expenseCategory?.trim() ||
                      fv.payeeName?.trim() ||
                      fv.budgetStatus !== 'NOT_APPLICABLE',
                  );

                  if (!purposeSummary && particulars.length === 0 && !hasMetaTags) {
                    return null;
                  }

                  return (
                    <div className="sm:col-span-2 lg:col-span-4">
                      <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10.5px] font-bold tracking-wider text-slate-600 uppercase">
                            Items / Particulars
                          </span>
                          {fv.budgetStatus !== 'NOT_APPLICABLE' && (
                            <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              Budget: {budgetLabel}
                            </span>
                          )}
                        </div>

                        {purposeSummary && (
                          <p className="font-semibold text-slate-900">
                            {purposeSummary}
                          </p>
                        )}

                        {particulars.length > 0 && (
                          <div className="overflow-x-auto rounded border border-slate-200 bg-white">
                            <table className="min-w-full border-collapse text-left text-[11.5px]">
                              <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-bold tracking-wide text-slate-600 uppercase">
                                <tr>
                                  <th className="w-10 px-2.5 py-1.5 text-center">
                                    #
                                  </th>
                                  <th className="px-2.5 py-1.5">
                                    Item / Particular
                                  </th>
                                  <th className="px-2.5 py-1.5 text-right">
                                    Qty / Specs
                                  </th>
                                  <th className="px-2.5 py-1.5 text-right">
                                    Unit Rate (₹)
                                  </th>
                                  <th className="px-2.5 py-1.5 text-right">
                                    Amount (₹)
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {particulars.map((item) => {
                                  const isExpert = item.itemType === 'EXPERT_TA';
                                  const qtySpec = isExpert
                                    ? item.taDetails || 'Honorarium'
                                    : item.qty !== null && item.qty !== undefined
                                      ? `${item.qty}${item.unitLabel ? ` ${item.unitLabel}` : ''}`
                                      : '';
                                  const rateCell = isExpert
                                    ? item.honorariumAmount !== null &&
                                      item.honorariumAmount !== undefined
                                      ? `Hon. ${formatCurrencyINR(item.honorariumAmount)}${item.taAmount ? ` + TA ${formatCurrencyINR(item.taAmount)}` : ''}`
                                      : ''
                                    : item.unitRate !== null &&
                                        item.unitRate !== undefined
                                      ? formatCurrencyINR(item.unitRate)
                                      : '';

                                  return (
                                    <tr key={`${item.srNo}-${item.label}`}>
                                      <td className="px-2.5 py-1.5 text-center font-semibold text-slate-500 tabular-nums">
                                        {item.srNo}
                                      </td>
                                      <td className="px-2.5 py-1.5 font-medium text-slate-900">
                                        <span>{item.label}</span>
                                        {isExpert && (
                                          <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-indigo-700">
                                            Expert / TA
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-2.5 py-1.5 text-right text-slate-600 tabular-nums">
                                        {qtySpec}
                                      </td>
                                      <td className="px-2.5 py-1.5 text-right text-slate-600 tabular-nums">
                                        {rateCell}
                                      </td>
                                      <td className="px-2.5 py-1.5 text-right font-semibold text-slate-900 tabular-nums">
                                        {formatCurrencyINR(item.amount)}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                              <tfoot className="border-t border-slate-200 bg-slate-50/80 text-[11px] font-bold text-slate-900">
                                <tr>
                                  <td colSpan={4} className="px-2.5 py-1.5 text-right">
                                    Items Total
                                    {fv.isFinalSanctioned &&
                                    fv.finalSanctionedAmount !== null &&
                                    fv.finalSanctionedAmount !== itemsTotal
                                      ? ` (Final Sanctioned by VP: ${formatCurrencyINR(fv.finalSanctionedAmount)})`
                                      : ''}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-right text-emerald-800 tabular-nums">
                                    {formatCurrencyINR(itemsTotal)}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        )}

                        {(fv.budgetHead?.trim() ||
                          fv.expenseCategory?.trim() ||
                          fv.payeeName?.trim()) && (
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200/70 pt-1.5 text-[11px] text-slate-600">
                            {fv.payeeName?.trim() && (
                              <span>
                                Payee:{' '}
                                <strong className="text-slate-900">
                                  {fv.payeeName.trim()}
                                </strong>
                              </span>
                            )}
                            {fv.budgetHead?.trim() && (
                              <span>
                                Budget Head:{' '}
                                <strong className="text-slate-900">
                                  {fv.budgetHead.trim()}
                                </strong>
                              </span>
                            )}
                            {fv.expenseCategory?.trim() && (
                              <span>
                                Category:{' '}
                                <strong className="text-slate-900">
                                  {fv.expenseCategory.trim()}
                                </strong>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {user &&
                  (user.role === 'ACCOUNTS' || user.role === 'ADMIN') &&
                  result.notesheetId &&
                  result.financialVerification.isFinalSanctioned &&
                  result.financialVerification.paymentStatus !== 'PAID' && (
                    <div className="sm:col-span-2 lg:col-span-4">
                      <div className="rounded-md border border-emerald-200 bg-emerald-50/50 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-950">
                            Accounts Payment Disbursement
                          </span>
                          <Link
                            to={`/notesheets/${result.notesheetId}`}
                            className="text-[11px] font-semibold text-blue-700 hover:underline"
                          >
                            Open Full Notesheet &rarr;
                          </Link>
                        </div>
                        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                          <input
                            type="text"
                            maxLength={150}
                            value={paymentRefInput}
                            onChange={(e) => {
                              setPaymentRefInput(e.target.value);
                              setPaymentActionError(null);
                            }}
                            placeholder="Voucher / UTR / Cheque Reference *"
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-600 focus:outline-none sm:w-64"
                          />
                          <input
                            type="text"
                            maxLength={500}
                            value={paymentNotesInput}
                            onChange={(e) => setPaymentNotesInput(e.target.value)}
                            placeholder="Disbursement remarks (optional)"
                            className="w-full flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={recordingPayment}
                            onClick={async () => {
                              if (!result.notesheetId) return;
                              if (!paymentRefInput.trim()) {
                                setPaymentActionError(
                                  'Enter Voucher / UTR Reference before marking as paid.',
                                );
                                return;
                              }
                              setRecordingPayment(true);
                              setPaymentActionError(null);
                              setPaymentSuccessMsg(null);
                              try {
                                await notesheetsApi.recordPayment(
                                  result.notesheetId,
                                  {
                                    paymentReference: paymentRefInput.trim(),
                                    remarks:
                                      paymentNotesInput.trim() || undefined,
                                  },
                                );
                                const refreshed =
                                  await notesheetsApi.verifyByCode(activeCode);
                                setResult(refreshed);
                                setPaymentRefInput('');
                                setPaymentNotesInput('');
                                setPaymentSuccessMsg(
                                  'Payment disbursement recorded successfully.',
                                );
                              } catch (err) {
                                setPaymentActionError(
                                  err instanceof Error
                                    ? err.message
                                    : 'Failed to record payment',
                                );
                              } finally {
                                setRecordingPayment(false);
                              }
                            }}
                            className="inline-flex shrink-0 items-center justify-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {recordingPayment
                              ? 'Recording...'
                              : 'Mark as Paid (Accounts)'}
                          </button>
                        </div>
                        {paymentActionError && (
                          <p className="mt-1.5 text-[11px] font-medium text-rose-700">
                            {paymentActionError}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                {paymentSuccessMsg && (
                  <div className="sm:col-span-2 lg:col-span-4">
                    <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
                      {paymentSuccessMsg}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Step-by-Step Approval Trail Summary */}
          <div className="space-y-1.5">
            <h2 className="text-[11px] font-bold tracking-wider text-slate-700 uppercase">
              Approval Trail Summary
            </h2>
            <DataGrid
              compact
              columns={trailColumns}
              data={result.approvalSummary}
              rowKey={(row) => row.stepNumber}
              emptyTitle="No approval steps recorded"
              emptyDescription="Workflow stages will appear once submitted."
            />
          </div>

          {/* Key Revision & Sanction Milestones */}
          {result.milestones.length > 0 && (
            <div className="space-y-1.5">
              <h2 className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                <History className="h-3.5 w-3.5 text-blue-600" />
                Key Revision &amp; Sanction Milestones
              </h2>
              <div className="divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-200 bg-white">
                {result.milestones.map((milestone) => {
                  const actionMeta = HISTORY_ACTION_LABELS[milestone.action] ?? {
                    label: milestone.action,
                    tone: 'slate' as const,
                  };
                  return (
                    <div
                      key={milestone.id}
                      className="flex flex-wrap items-start justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="indigo" size="xs" rounded="md">
                            v{milestone.version}
                          </Badge>
                          <Badge tone={actionMeta.tone} size="xs" rounded="md">
                            {actionMeta.label}
                          </Badge>
                          {milestone.role && (
                            <span className="font-semibold text-slate-800">
                              {milestone.role}
                            </span>
                          )}
                          {milestone.actorName && (
                            <span className="text-slate-600">
                              — {normalizeAuthorityName(milestone.actorName)}
                            </span>
                          )}
                          {milestone.isFinalSanction && (
                            <Badge tone="emerald" size="xs" rounded="md">
                              Locked Final Sanction
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11.5px] text-slate-700">
                          {milestone.summary}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                        {formatDateTime(milestone.actedAt)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (isAuthenticated) {
    return content;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-12 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <TenantLogo
              tenant={tenant}
              variant="square"
              className="h-8 w-8 shrink-0 rounded-md bg-white object-contain sm:h-9 sm:w-9 print:block"
            />
            <div className="leading-tight">
              <p className="text-xs font-extrabold tracking-wide text-slate-900">
                {(tenant?.shortName || tenant?.name || 'SWARRNIM UNIVERSITY').toUpperCase()} ERP
              </p>
              <p className="text-[10px] font-medium text-slate-500">
                Public Document Authenticity Verification
              </p>
            </div>
          </div>

          <Link
            to="/notesheets"
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Open ERP Portal &rarr;
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-4 sm:px-6">{content}</main>
    </div>
  );
}
