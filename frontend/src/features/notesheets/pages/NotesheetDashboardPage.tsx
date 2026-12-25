import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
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
import { useAuth } from '../../../context/AuthContext';
import {
  Badge,
  PortalHeaderBanner,
  StatusBadge,
  TooltipButton,
} from '../../../shared/components';
import type { RoleCode } from '../../../types/notesheet.types';
import {
  formatCurrencyINR,
  formatDate,
  toSafeHttpsUrl,
} from '../../../utils/formatters';
import { getNotesheetRoutingStatus } from '../../../utils/routing-status';
import {
  notesheetsApi,
  type NotesheetDashboardSummary,
} from '../api/notesheets.api';

type PreviewMode = 'pending' | 'recent';

interface BreakdownBucket {
  key: string;
  label: string;
  count: number;
  amount: number;
  barClass: string;
  dotClass: string;
}

const ROLE_PENDING_HINTS: Record<RoleCode, string> = {
  FACULTY: 'Returned or awaiting your update',
  HOD: 'Awaiting HOD endorsement',
  HOI: 'Awaiting HOI endorsement',
  RO_OFFICE: 'Awaiting R.O inward & forwarding',
  VICE_PRESIDENT: 'Ready for final VP sanction',
  PRESIDENT: 'Executive oversight queue',
  ACADEMIC_HEAD: 'Academic oversight queue',
  ACCOUNTS: 'Accounts disbursement queue',
  ADMIN: 'Assigned to admin queue',
  SUPER_ADMIN: 'Platform SaaS overview',
  STUDENT: 'Student portal',
};

const STATUS_BUCKET_META: Record<
  string,
  { label: string; barClass: string; dotClass: string }
> = {
  APPROVED: {
    label: 'Sanctioned / Completed',
    barClass: 'bg-emerald-500',
    dotClass: 'bg-emerald-500',
  },
  IN_REVIEW: {
    label: 'In Approval / Routing',
    barClass: 'bg-blue-500',
    dotClass: 'bg-blue-500',
  },
  ON_HOLD: {
    label: 'On Hold',
    barClass: 'bg-amber-500',
    dotClass: 'bg-amber-500',
  },
  RETURNED: {
    label: 'Returned / Rejected',
    barClass: 'bg-rose-500',
    dotClass: 'bg-rose-500',
  },
  DRAFT: {
    label: 'Drafts',
    barClass: 'bg-slate-400',
    dotClass: 'bg-slate-400',
  },
};

const STAGE_BUCKET_META: Record<
  string,
  { label: string; barClass: string; dotClass: string }
> = {
  FACULTY: {
    label: 'Faculty / Initiator',
    barClass: 'bg-slate-500',
    dotClass: 'bg-slate-500',
  },
  HOD: {
    label: 'HOD Review',
    barClass: 'bg-sky-500',
    dotClass: 'bg-sky-500',
  },
  HOI: {
    label: 'HOI Review',
    barClass: 'bg-indigo-500',
    dotClass: 'bg-indigo-500',
  },
  RO_OFFICE: {
    label: 'R.O Office Inward / Review',
    barClass: 'bg-purple-500',
    dotClass: 'bg-purple-500',
  },
  VICE_PRESIDENT: {
    label: 'Vice President (Final Sanction)',
    barClass: 'bg-amber-500',
    dotClass: 'bg-amber-500',
  },
  POST_SANCTION: {
    label: 'Sanctioned -> R.O Follow-Up',
    barClass: 'bg-emerald-500',
    dotClass: 'bg-emerald-500',
  },
};

const INITIAL_STATS: NotesheetDashboardSummary = {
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
  totalAmount: 0,
  recentItems: [],
  statusBreakdown: [],
  stageBreakdown: [],
};

export function NotesheetDashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [stats, setStats] = useState<NotesheetDashboardSummary>(INITIAL_STATS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('pending');
  const [statusCardOpen, setStatusCardOpen] = useState(true);
  const [stageCardOpen, setStageCardOpen] = useState(true);
  const [expandedRecords, setExpandedRecords] = useState<
    Record<number, boolean>
  >({});

  const role: RoleCode = user?.role ?? 'FACULTY';
  const canCreateNotesheet =
    Boolean(user) &&
    (user?.role === 'ADMIN' || user?.permissions?.notesheets?.create !== false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const summary = await notesheetsApi.getDashboardSummary();
      setStats(summary);

      if (summary.pendingItems.length === 0 && summary.recentItems.length > 0) {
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

  const { statusBreakdown, stageBreakdown, sampleTotalAmount } = useMemo(() => {
    const allStatusBuckets: BreakdownBucket[] = stats.statusBreakdown.map(
      (item) => {
        const meta = STATUS_BUCKET_META[item.key] ?? {
          label: item.key,
          barClass: 'bg-slate-400',
          dotClass: 'bg-slate-400',
        };
        return {
          key: item.key,
          label: meta.label,
          count: item.count,
          amount: item.amount,
          barClass: meta.barClass,
          dotClass: meta.dotClass,
        };
      },
    );
    const allStageBuckets: BreakdownBucket[] = stats.stageBreakdown.map(
      (item) => {
        const meta = STAGE_BUCKET_META[item.key] ?? {
          label: item.key,
          barClass: 'bg-slate-400',
          dotClass: 'bg-slate-400',
        };
        return {
          key: item.key,
          label: meta.label,
          count: item.count,
          amount: item.amount,
          barClass: meta.barClass,
          dotClass: meta.dotClass,
        };
      },
    );

    const activeStatuses = allStatusBuckets.filter((b) => b.count > 0);
    const activeStages = allStageBuckets.filter((b) => b.count > 0);

    return {
      statusBreakdown:
        activeStatuses.length > 0 ? activeStatuses : allStatusBuckets,
      stageBreakdown:
        activeStages.length > 0 ? activeStages : allStageBuckets,
      sampleTotalAmount: stats.totalAmount,
    };
  }, [stats.stageBreakdown, stats.statusBreakdown, stats.totalAmount]);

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
      hint: 'Active workflow & R.O queue',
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

  const breakdownSampleSize = stats.allTotal;

  return (
    <div className="space-y-4">
      {/* Unified Role-Based Portal Header Banner */}
      <PortalHeaderBanner
        actions={
          <>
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
          </>
        }
      />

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

      {/* Compact Google Forms-Style Responses Summary Strip */}
      <section
        aria-label="Notesheet Responses Summary Strip"
        className="overflow-hidden rounded-lg border border-slate-200 border-t-4 border-t-blue-600 bg-white shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900 tabular-nums">
              {loading ? '—' : stats.allTotal}
            </span>
            <span className="text-xs font-semibold text-slate-700">
              {stats.allTotal === 1 ? 'Response' : 'Responses'} in Scope
            </span>
            <span className="hidden text-slate-300 sm:inline">|</span>
            <span className="hidden text-xs font-medium text-slate-600 tabular-nums sm:inline">
              Total Value: {loading ? '—' : formatCurrencyINR(sampleTotalAmount)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 p-3 sm:grid-cols-2 xl:grid-cols-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => navigate(card.to)}
                className={`group flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-3 text-left transition ${card.borderAccent} hover:bg-slate-50/50`}
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                      {card.label}
                    </span>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span
                        className={`text-xl font-extrabold tabular-nums ${card.countClass}`}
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
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${card.iconClass}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                </div>

                <div className="mt-2 flex w-full items-center justify-between gap-2 border-t border-slate-100 pt-1.5 text-[11px] leading-snug text-slate-500">
                  <span className="truncate">{card.hint}</span>
                  <ArrowRight className="h-3 w-3 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-700" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Google Forms-Style Collapsible Breakdown & Record Cards */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Collapsible Status & Stage Breakdown Cards */}
        <div className="space-y-3 lg:col-span-5">
          {/* Card 1: By Workflow Status */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
            <button
              type="button"
              onClick={() => setStatusCardOpen((prev) => !prev)}
              aria-expanded={statusCardOpen}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-slate-50/70"
            >
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-blue-100 bg-blue-50 text-blue-600">
                  <BarChart3 className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-xs font-bold tracking-wide text-slate-800 uppercase">
                    By Workflow Status
                  </h2>
                  <p className="truncate text-[11px] text-slate-500">
                    {loading
                      ? 'Calculating distribution...'
                      : `${stats.allTotal} notesheet${stats.allTotal === 1 ? '' : 's'} · ${formatCurrencyINR(sampleTotalAmount)}`}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {stats.allTotal > breakdownSampleSize && (
                  <Badge tone="slate" size="xs" rounded="md">
                    Latest {breakdownSampleSize}
                  </Badge>
                )}
                {statusCardOpen ? (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                )}
              </div>
            </button>

            {statusCardOpen && (
              <div className="border-t border-slate-100 px-4 py-3">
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
                  <div className="rounded-md border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-xs text-slate-500">
                    No notesheet responses recorded in your scope yet.
                  </div>
                ) : (
                  <div className="space-y-2.5">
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
                              <strong className="text-slate-900">
                                {item.count}
                              </strong>{' '}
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
                )}
              </div>
            )}
          </div>

          {/* Card 2: By Current Routing Stage */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
            <button
              type="button"
              onClick={() => setStageCardOpen((prev) => !prev)}
              aria-expanded={stageCardOpen}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-slate-50/70"
            >
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-indigo-100 bg-indigo-50 text-indigo-600">
                  <GitBranch className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-xs font-bold tracking-wide text-slate-800 uppercase">
                    By Current Routing Stage
                  </h2>
                  <p className="truncate text-[11px] text-slate-500">
                    {loading
                      ? 'Loading stages...'
                      : `${stageBreakdown.length} active stage${stageBreakdown.length === 1 ? '' : 's'}`}
                  </p>
                </div>
              </div>
              {stageCardOpen ? (
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              )}
            </button>

            {stageCardOpen && (
              <div className="border-t border-slate-100 px-4 py-3">
                {loading ? (
                  <div className="space-y-2.5">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div key={idx} className="space-y-1 animate-pulse">
                        <div className="h-3 w-2/3 rounded bg-slate-200/70" />
                        <div className="h-2 w-full rounded-full bg-slate-100" />
                      </div>
                    ))}
                  </div>
                ) : breakdownSampleSize === 0 ? (
                  <div className="rounded-md border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-xs text-slate-500">
                    No stage data available yet.
                  </div>
                ) : (
                  <div className="space-y-2.5">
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
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Recent / Pending Collapsible Record Cards */}
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs sm:p-4 lg:col-span-7">
          <div className="flex flex-col gap-2 border-b border-slate-100 pb-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => setPreviewMode('pending')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition sm:py-1 ${
                  previewMode === 'pending'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Inbox className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  Pending ({loading ? '—' : stats.pendingCount})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('recent')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition sm:py-1 ${
                  previewMode === 'recent'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Recent Summary</span>
              </button>
            </div>

            <Link
              to={
                previewMode === 'pending'
                  ? '/notesheets?tab=inbox'
                  : '/notesheets?tab=all'
              }
              className="inline-flex items-center justify-center gap-1 rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-blue-700 hover:bg-blue-100 sm:border-transparent sm:bg-transparent sm:px-0 sm:py-0 sm:text-blue-600 sm:hover:bg-transparent sm:hover:underline"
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
                  ? 'Submitted notesheets routed to your role will appear here. Switch to Recent Summary or create a new proposal.'
                  : 'Create a new official notesheet or open the full registry to adjust your filters.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {previewRows.map((row, index) => {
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
                const isExpanded =
                  expandedRecords[row.id] ?? index < 2;

                return (
                  <article
                    key={row.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/40 px-3.5 py-2.5 transition hover:border-blue-200 hover:bg-white"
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

                      <div className="flex flex-wrap items-center gap-1.5">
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
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedRecords((prev) => ({
                              ...prev,
                              [row.id]: !isExpanded,
                            }))
                          }
                          aria-expanded={isExpanded}
                          aria-label={
                            isExpanded
                              ? 'Collapse record details'
                              : 'Expand record details'
                          }
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/notesheets/${row.id}`)}
                      className="mt-1.5 block text-left text-[13px] leading-snug font-semibold text-slate-900 hover:text-blue-700"
                    >
                      {row.subject}
                    </button>

                    {isExpanded && (
                      <div className="mt-2 flex flex-col gap-2 border-t border-slate-200/70 pt-2 text-[11px] text-slate-500 md:flex-row md:items-center md:justify-between">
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

                        <div className="grid grid-cols-2 gap-1.5 md:flex md:shrink-0 md:items-center md:gap-1">
                          {safeAttachmentUrl && (
                            <a
                              href={safeAttachmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={
                                row.attachmentTitle ||
                                'Open External Attachment'
                              }
                              aria-label="Open Attachment"
                              className="col-span-2 inline-flex items-center justify-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100 md:py-1"
                            >
                              <ExternalLink className="h-3 w-3" />
                              Open Attachment
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => navigate(`/notesheets/${row.id}`)}
                            className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 md:hidden"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/notesheets/${row.id}/print`)
                            }
                            className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 md:hidden"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print PDF
                          </button>
                          <span className="hidden md:inline-flex md:items-center md:gap-1">
                            <TooltipButton
                              tooltip="View Details"
                              onClick={() => navigate(`/notesheets/${row.id}`)}
                            >
                              <Eye className="h-3.5 w-3.5 text-blue-600" />
                            </TooltipButton>
                            <TooltipButton
                              tooltip="Print / Export PDF"
                              onClick={() =>
                                navigate(`/notesheets/${row.id}/print`)
                              }
                            >
                              <Printer className="h-3.5 w-3.5 text-slate-600" />
                            </TooltipButton>
                          </span>
                        </div>
                      </div>
                    )}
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
