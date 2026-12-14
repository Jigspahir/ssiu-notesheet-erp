import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Eye,
  FileEdit,
  FilePlus2,
  GitBranch,
  Inbox,
  Layers,
  Printer,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROLE_LABELS } from '../../../constants/notesheet.constants';
import { useAuth } from '../../../context/AuthContext';
import { Badge, StatusBadge, TooltipButton } from '../../../shared/components';
import type { Notesheet, RoleCode } from '../../../types/notesheet.types';
import {
  formatCurrencyINR,
  formatDate,
  formatDepartmentLabel,
  formatUniversityLabel,
  toSafeHttpsUrl,
} from '../../../utils/formatters';
import { getNotesheetRoutingStatus } from '../../../utils/routing-status';
import { notesheetsApi } from '../api/notesheets.api';

type PreviewMode = 'pending' | 'recent';

interface BreakdownBucket {
  key: string;
  label: string;
  count: number;
  amount: number;
  barClass: string;
  dotClass: string;
}

const ROLE_DASHBOARD_SUBTITLES: Record<RoleCode, string> = {
  FACULTY:
    'Draft proposals, submit official notesheets, and track approvals across your department.',
  HOD: 'Review departmental submissions, endorse proposals to HOI, and manage department drafts.',
  HOI: 'Evaluate institute notesheets endorsed by HODs and route verified requests to the Registrar Office.',
  RO_OFFICE:
    'Assign official R.O Inward numbers, audit university-wide submissions, and oversee post-sanction follow-ups.',
  VICE_PRESIDENT:
    'Review R.O-verified proposals across all departments and grant final executive sanction.',
  ACADEMIC_HEAD:
    'Supervise academic institutes and departments, track notesheets, and review academic activity.',
  ACCOUNTS:
    'Verify sanctioned financial notesheets, review payment purposes, and record payment disbursement.',
  ADMIN:
    'Monitor university-wide notesheet workflows, departmental queues, and document verification activity.',
  STUDENT: 'Student Portal',
};

const ROLE_PENDING_HINTS: Record<RoleCode, string> = {
  FACULTY: 'Returned or awaiting your update',
  HOD: 'Awaiting HOD endorsement',
  HOI: 'Awaiting HOI endorsement',
  RO_OFFICE: 'Awaiting R.O inward & forwarding',
  VICE_PRESIDENT: 'Ready for final VP sanction',
  ACADEMIC_HEAD: 'Academic oversight queue',
  ACCOUNTS: 'Accounts disbursement queue',
  ADMIN: 'Assigned to admin queue',
  STUDENT: 'Student portal',
};

function getEffectiveNotesheetAmount(row: Notesheet): number {
  if (!row.hasFinancialExpenditure) return 0;
  const raw =
    row.status === 'APPROVED' || row.status === 'COMPLETED'
      ? (row.sanctionedAmount ?? row.requestedAmount ?? 0)
      : (row.requestedAmount ?? 0);
  const val = Number(raw);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function sumNotesheetAmounts(rows: Notesheet[], preferSanctioned = false): number {
  return rows.reduce((sum, row) => {
    if (!row.hasFinancialExpenditure) return sum;
    const raw = preferSanctioned
      ? (row.sanctionedAmount ?? row.requestedAmount ?? 0)
      : (row.requestedAmount ?? 0);
    const val = Number(raw);
    return Number.isFinite(val) && val > 0 ? sum + val : sum;
  }, 0);
}

interface DashboardStatsState {
  pendingCount: number;
  pendingAmount: number;
  pendingItems: Notesheet[];
  inApprovalCount: number;
  inApprovalAmount: number;
  sanctionedCount: number;
  sanctionedAmount: number;
  draftsCount: number;
  draftsAmount: number;
  allTotal: number;
  allItems: Notesheet[];
  recentItems: Notesheet[];
}

const INITIAL_STATS: DashboardStatsState = {
  pendingCount: 0,
  pendingAmount: 0,
  pendingItems: [],
  inApprovalCount: 0,
  inApprovalAmount: 0,
  sanctionedCount: 0,
  sanctionedAmount: 0,
  draftsCount: 0,
  draftsAmount: 0,
  allTotal: 0,
  allItems: [],
  recentItems: [],
};

export function NotesheetDashboardPage() {
  const navigate = useNavigate();
  const { user, scope } = useAuth();

  const [stats, setStats] = useState<DashboardStatsState>(INITIAL_STATS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('pending');

  const role: RoleCode = user?.role ?? 'FACULTY';
  const canCreateNotesheet =
    Boolean(user) &&
    (user?.role === 'ADMIN' || user?.permissions?.notesheets?.create !== false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [inboxRes, inReviewRes, approvedRes, draftsRes, allRes] =
        await Promise.all([
          notesheetsApi.list({ inboxOnly: true, limit: 100 }),
          notesheetsApi.list({ status: 'IN_REVIEW', limit: 100 }),
          notesheetsApi.list({ status: 'APPROVED', limit: 100 }),
          notesheetsApi.list({ status: 'DRAFT', limit: 100 }),
          notesheetsApi.list({ limit: 100 }),
        ]);

      setStats({
        pendingCount: inboxRes.meta.total,
        pendingAmount: sumNotesheetAmounts(inboxRes.data),
        pendingItems: inboxRes.data.slice(0, 6),
        inApprovalCount: inReviewRes.meta.total,
        inApprovalAmount: sumNotesheetAmounts(inReviewRes.data),
        sanctionedCount: approvedRes.meta.total,
        sanctionedAmount: sumNotesheetAmounts(approvedRes.data, true),
        draftsCount: draftsRes.meta.total,
        draftsAmount: sumNotesheetAmounts(draftsRes.data),
        allTotal: allRes.meta.total,
        allItems: allRes.data,
        recentItems: allRes.data.slice(0, 6),
      });

      if (inboxRes.data.length === 0 && allRes.data.length > 0) {
        setPreviewMode('recent');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load dashboard summary',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const scopeContextLabel = useMemo(() => {
    if (!user) return '';
    const univ = user.universityCode || formatUniversityLabel(user);
    const dept = scope?.isUniversityWide
      ? 'All Departments'
      : user.accessScope === 'ALL_ACADEMIC'
        ? 'All Academic Institutes & Departments'
        : formatDepartmentLabel(user);
    return `${univ} · ${dept}`;
  }, [scope?.isUniversityWide, user]);

  const { statusBreakdown, stageBreakdown, sampleTotalAmount } = useMemo(() => {
    const statusMap: Record<string, BreakdownBucket> = {
      APPROVED: {
        key: 'APPROVED',
        label: 'Sanctioned / Completed',
        count: 0,
        amount: 0,
        barClass: 'bg-emerald-500',
        dotClass: 'bg-emerald-500',
      },
      IN_REVIEW: {
        key: 'IN_REVIEW',
        label: 'In Approval / Routing',
        count: 0,
        amount: 0,
        barClass: 'bg-blue-500',
        dotClass: 'bg-blue-500',
      },
      ON_HOLD: {
        key: 'ON_HOLD',
        label: 'On Hold',
        count: 0,
        amount: 0,
        barClass: 'bg-amber-500',
        dotClass: 'bg-amber-500',
      },
      RETURNED: {
        key: 'RETURNED',
        label: 'Returned / Rejected',
        count: 0,
        amount: 0,
        barClass: 'bg-rose-500',
        dotClass: 'bg-rose-500',
      },
      DRAFT: {
        key: 'DRAFT',
        label: 'Drafts',
        count: 0,
        amount: 0,
        barClass: 'bg-slate-400',
        dotClass: 'bg-slate-400',
      },
    };

    const stageMap: Record<string, BreakdownBucket> = {
      FACULTY: {
        key: 'FACULTY',
        label: 'Faculty / Initiator',
        count: 0,
        amount: 0,
        barClass: 'bg-slate-500',
        dotClass: 'bg-slate-500',
      },
      HOD: {
        key: 'HOD',
        label: 'HOD Review',
        count: 0,
        amount: 0,
        barClass: 'bg-sky-500',
        dotClass: 'bg-sky-500',
      },
      HOI: {
        key: 'HOI',
        label: 'HOI Review',
        count: 0,
        amount: 0,
        barClass: 'bg-indigo-500',
        dotClass: 'bg-indigo-500',
      },
      RO_OFFICE: {
        key: 'RO_OFFICE',
        label: 'R.O Office Inward / Review',
        count: 0,
        amount: 0,
        barClass: 'bg-purple-500',
        dotClass: 'bg-purple-500',
      },
      VICE_PRESIDENT: {
        key: 'VICE_PRESIDENT',
        label: 'Vice President (Final Sanction)',
        count: 0,
        amount: 0,
        barClass: 'bg-amber-500',
        dotClass: 'bg-amber-500',
      },
      POST_SANCTION: {
        key: 'POST_SANCTION',
        label: 'Sanctioned -> R.O Follow-Up',
        count: 0,
        amount: 0,
        barClass: 'bg-emerald-500',
        dotClass: 'bg-emerald-500',
      },
    };

    let totalAmt = 0;

    for (const row of stats.allItems) {
      const amt = getEffectiveNotesheetAmount(row);
      totalAmt += amt;

      if (row.status === 'APPROVED' || row.status === 'COMPLETED') {
        statusMap.APPROVED.count += 1;
        statusMap.APPROVED.amount += amt;
        stageMap.POST_SANCTION.count += 1;
        stageMap.POST_SANCTION.amount += amt;
        continue;
      }

      if (row.status === 'DRAFT' || row.status === 'CANCELLED') {
        statusMap.DRAFT.count += 1;
        statusMap.DRAFT.amount += amt;
      } else if (row.status === 'ON_HOLD') {
        statusMap.ON_HOLD.count += 1;
        statusMap.ON_HOLD.amount += amt;
      } else if (
        row.status === 'CHANGES_REQUESTED' ||
        row.status === 'REJECTED'
      ) {
        statusMap.RETURNED.count += 1;
        statusMap.RETURNED.amount += amt;
      } else {
        statusMap.IN_REVIEW.count += 1;
        statusMap.IN_REVIEW.amount += amt;
      }

      if (row.currentStepRole && stageMap[row.currentStepRole]) {
        stageMap[row.currentStepRole].count += 1;
        stageMap[row.currentStepRole].amount += amt;
      }
    }

    const activeStatuses = Object.values(statusMap).filter((b) => b.count > 0);
    const activeStages = Object.values(stageMap).filter((b) => b.count > 0);

    return {
      statusBreakdown:
        activeStatuses.length > 0 ? activeStatuses : Object.values(statusMap),
      stageBreakdown:
        activeStages.length > 0 ? activeStages : Object.values(stageMap),
      sampleTotalAmount: totalAmt,
    };
  }, [stats.allItems]);

  const previewRows =
    previewMode === 'pending' ? stats.pendingItems : stats.recentItems;

  const kpiCards = [
    {
      id: 'pending',
      label: 'Pending My Action',
      count: stats.pendingCount,
      amount: stats.pendingAmount,
      hint: ROLE_PENDING_HINTS[role],
      icon: Inbox,
      iconClass: 'border-blue-200 bg-blue-50 text-blue-600',
      borderAccent: 'hover:border-blue-300',
      countClass: 'text-blue-700',
      to: '/notesheets?tab=inbox',
    },
    {
      id: 'in-approval',
      label: 'In Approval / Routing',
      count: stats.inApprovalCount,
      amount: stats.inApprovalAmount,
      hint: 'Active departmental & R.O workflow',
      icon: Clock3,
      iconClass: 'border-indigo-200 bg-indigo-50 text-indigo-600',
      borderAccent: 'hover:border-indigo-300',
      countClass: 'text-indigo-700',
      to: '/notesheets?tab=all&status=IN_REVIEW',
    },
    {
      id: 'sanctioned',
      label: 'Sanctioned',
      count: stats.sanctionedCount,
      amount: stats.sanctionedAmount,
      hint: 'VP approved & locked',
      icon: CheckCircle2,
      iconClass: 'border-emerald-200 bg-emerald-50 text-emerald-600',
      borderAccent: 'hover:border-emerald-300',
      countClass: 'text-emerald-700',
      to: '/notesheets?tab=completed',
    },
    {
      id: 'drafts',
      label: 'Drafts',
      count: stats.draftsCount,
      amount: stats.draftsAmount,
      hint: 'Saved unsubmitted proposals',
      icon: FileEdit,
      iconClass: 'border-amber-200 bg-amber-50 text-amber-600',
      borderAccent: 'hover:border-amber-300',
      countClass: 'text-amber-700',
      to: '/notesheets?tab=drafts',
    },
  ] as const;

  const breakdownSampleSize = stats.allItems.length;

  return (
    <div className="space-y-4">
      {/* Compact Welcome & Quick Actions Header */}
      <section className="flex flex-col gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-2xs lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base font-bold text-slate-900 sm:text-lg">
              Welcome{user ? `, ${user.fullName}` : ''}
            </h1>
            <Badge tone="indigo" size="xs" rounded="md">
              {ROLE_LABELS[role]}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs leading-snug text-slate-600">
            {ROLE_DASHBOARD_SUBTITLES[role]}
          </p>
          {scopeContextLabel && (
            <p className="mt-0.5 truncate text-[11px] leading-snug font-medium text-slate-500">
              Scope: {scopeContextLabel}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-nowrap">
          {canCreateNotesheet && (
            <Link
              to="/notesheets/new"
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-white shadow-2xs transition hover:bg-blue-700"
            >
              <FilePlus2 className="h-3.5 w-3.5 shrink-0" />
              Create Notesheet
            </Link>
          )}
          <Link
            to="/verify"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-700 transition hover:bg-slate-50"
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            Verify Document
          </Link>
          <Link
            to="/notesheets?tab=all"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-700 transition hover:bg-slate-50"
          >
            <Layers className="h-3.5 w-3.5 shrink-0 text-slate-600" />
            View All Notesheets
          </Link>
        </div>
      </section>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {/* 4 Compact KPI Summary Cards */}
      <section
        aria-label="Notesheet KPI Summary"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => navigate(card.to)}
              className={`group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-3.5 text-left shadow-2xs transition ${card.borderAccent} hover:shadow-xs`}
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    {card.label}
                  </span>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span
                      className={`text-2xl font-extrabold tabular-nums ${card.countClass}`}
                    >
                      {loading ? '—' : card.count}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                      {loading
                        ? ''
                        : card.amount > 0
                          ? formatCurrencyINR(card.amount)
                          : 'Rs. 0'}
                    </span>
                  </div>
                </div>
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${card.iconClass}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>

              <div className="mt-2.5 flex w-full items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                <span className="truncate">{card.hint}</span>
                <ArrowRight className="h-3 w-3 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-700" />
              </div>
            </button>
          );
        })}
      </section>

      {/* Google Forms-Style Response Summary Section */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Status & Stage Breakdown */}
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 shadow-2xs lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md border border-blue-100 bg-blue-50 text-blue-600">
                <BarChart3 className="h-3.5 w-3.5" />
              </div>
              <div>
                <h2 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                  Status &amp; Stage Breakdown
                </h2>
                <p className="text-[11px] text-slate-500">
                  {loading
                    ? 'Calculating distribution...'
                    : `${stats.allTotal} accessible notesheet${stats.allTotal === 1 ? '' : 's'} · ${formatCurrencyINR(sampleTotalAmount)}`}
                </p>
              </div>
            </div>
            {stats.allTotal > breakdownSampleSize && (
              <Badge tone="slate" size="xs" rounded="md">
                Latest {breakdownSampleSize}
              </Badge>
            )}
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="space-y-1 animate-pulse">
                  <div className="h-3 w-2/3 rounded bg-slate-200/70" />
                  <div className="h-2 w-full rounded-full bg-slate-100" />
                </div>
              ))}
            </div>
          ) : breakdownSampleSize === 0 ? (
            <div className="rounded-md border border-dashed border-slate-200 bg-slate-50/70 px-3 py-5 text-center text-xs text-slate-500">
              No notesheet responses recorded in your scope yet.
            </div>
          ) : (
            <div className="space-y-4">
              {/* By Status */}
              <div className="space-y-2.5">
                <p className="text-[10.5px] font-bold tracking-wider text-slate-500 uppercase">
                  By Workflow Status
                </p>
                {statusBreakdown.map((item) => {
                  const pct =
                    breakdownSampleSize > 0
                      ? Math.round((item.count / breakdownSampleSize) * 100)
                      : 0;
                  return (
                    <div key={item.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-1.5 font-medium text-slate-700">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${item.dotClass}`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="shrink-0 text-[11.5px] text-slate-600 tabular-nums">
                          <strong className="text-slate-900">{item.count}</strong>{' '}
                          ({pct}%)
                          {item.amount > 0
                            ? ` · ${formatCurrencyINR(item.amount)}`
                            : ''}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all ${item.barClass}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* By Current Stage */}
              <div className="space-y-2.5 border-t border-slate-100 pt-3">
                <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-slate-500 uppercase">
                  <GitBranch className="h-3 w-3 text-slate-400" />
                  By Current Routing Stage
                </p>
                {stageBreakdown.map((stage) => {
                  const pct =
                    breakdownSampleSize > 0
                      ? Math.round((stage.count / breakdownSampleSize) * 100)
                      : 0;
                  return (
                    <div key={stage.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-1.5 font-medium text-slate-700">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${stage.dotClass}`}
                          />
                          <span className="truncate">{stage.label}</span>
                        </span>
                        <span className="shrink-0 text-[11.5px] text-slate-600 tabular-nums">
                          <strong className="text-slate-900">
                            {stage.count}
                          </strong>{' '}
                          ({pct}%)
                          {stage.amount > 0
                            ? ` · ${formatCurrencyINR(stage.amount)}`
                            : ''}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all ${stage.barClass}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Recent Notesheets Summary */}
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 shadow-2xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewMode('pending')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  previewMode === 'pending'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Inbox className="h-3.5 w-3.5" />
                Pending My Action ({loading ? '—' : stats.pendingCount})
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('recent')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  previewMode === 'recent'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Recent Notesheets Summary
              </button>
            </div>

            <Link
              to={
                previewMode === 'pending'
                  ? '/notesheets?tab=inbox'
                  : '/notesheets?tab=all'
              }
              className="inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap text-blue-600 hover:text-blue-700 hover:underline"
            >
              Open Full Registry
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="animate-pulse rounded-md border border-slate-200 p-3"
                >
                  <div className="h-3.5 w-1/3 rounded bg-slate-200/80" />
                  <div className="mt-2 h-3 w-3/4 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : previewRows.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50/70 px-4 py-7 text-center text-slate-500">
              <Inbox className="h-5 w-5 text-slate-400" />
              <p className="mt-1.5 text-xs font-semibold text-slate-700">
                {previewMode === 'pending'
                  ? 'No notesheets awaiting your action'
                  : 'No accessible notesheets found'}
              </p>
              <p className="mt-0.5 max-w-md text-[11px]">
                {previewMode === 'pending'
                  ? 'Submitted notesheets routed to your role will appear here. Switch to Recent Notesheets Summary or create a new proposal.'
                  : 'Create a new official notesheet or open the full registry to adjust your filters.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {previewRows.map((row) => {
                const routing = getNotesheetRoutingStatus(row);
                const isSanctioned =
                  (row.status === 'APPROVED' || row.status === 'COMPLETED') &&
                  row.sanctionedAmount !== null;
                const amountValue = row.sanctionedAmount ?? row.requestedAmount;
                const deptLabel = row.department
                  ? `${row.department.code} — ${row.department.name}`
                  : `Dept #${row.departmentId}`;
                const initiatorName = row.initiatorUser?.fullName ?? '—';
                const safeAttachmentUrl = toSafeHttpsUrl(row.attachmentUrl);

                return (
                  <article
                    key={row.id}
                    className="rounded-md border border-slate-200 bg-slate-50/40 px-3.5 py-2.5 transition hover:border-blue-200 hover:bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/notesheets/${row.id}`)}
                          className="font-mono text-xs font-bold text-blue-700 hover:underline"
                        >
                          {row.outwardNumber ?? 'Draft (Not Submitted)'}
                        </button>
                        <Badge tone="indigo" size="xs" rounded="md">
                          v{row.version}
                        </Badge>
                        {row.inwardNumber ? (
                          <span className="rounded bg-purple-50 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-purple-700 ring-1 ring-purple-200/80">
                            R.O: {row.inwardNumber}
                          </span>
                        ) : (
                          row.status !== 'DRAFT' && (
                            <span className="text-[10.5px] font-medium text-slate-500">
                              R.O: Inward Pending
                            </span>
                          )
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {row.hasFinancialExpenditure ? (
                          <span
                            className={`text-xs font-bold tabular-nums ${
                              isSanctioned
                                ? 'text-emerald-700'
                                : 'text-slate-900'
                            }`}
                          >
                            {formatCurrencyINR(amountValue)}
                            {isSanctioned ? ' · Sanctioned' : ''}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Non-Financial
                          </span>
                        )}
                        <StatusBadge status={row.status} size="xs" />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/notesheets/${row.id}`)}
                      className="mt-1.5 block text-left text-[13px] leading-snug font-semibold text-slate-900 hover:text-blue-700"
                    >
                      {row.subject}
                    </button>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-1.5 text-[11px] text-slate-500">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-medium text-slate-700">
                          {deptLabel}
                        </span>
                        <span>&middot;</span>
                        <span>{initiatorName}</span>
                        <span>&middot;</span>
                        <span className="tabular-nums">
                          {formatDate(row.submittedAt ?? row.createdAt)}
                        </span>
                        <span>&middot;</span>
                        <span
                          title={routing.channelSummary}
                          className="font-medium text-slate-600"
                        >
                          {routing.stageBadgeLabel}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {safeAttachmentUrl && (
                          <a
                            href={safeAttachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={
                              row.attachmentTitle || 'Open External Attachment'
                            }
                            aria-label="Open Attachment"
                            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[10.5px] font-semibold text-blue-700 transition hover:bg-blue-100"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Open Attachment
                          </a>
                        )}
                        <TooltipButton
                          tooltip="View Details"
                          onClick={() => navigate(`/notesheets/${row.id}`)}
                        >
                          <Eye className="h-3.5 w-3.5 text-blue-600" />
                        </TooltipButton>
                        <TooltipButton
                          tooltip="Print / Export PDF"
                          onClick={() => navigate(`/notesheets/${row.id}/print`)}
                        >
                          <Printer className="h-3.5 w-3.5 text-slate-600" />
                        </TooltipButton>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
