import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Filter,
  Loader2,
  RefreshCw,
  Save,
  Search,
  Ticket,
  UserCheck,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ROLE_LABELS } from '../../../constants/notesheet.constants';
import { Badge } from '../../../shared/components';
import { downloadRowsAsCsv, type CsvColumn } from '../../../utils/csv';
import { formatDateTime } from '../../../utils/formatters';
import {
  getProfileCategoryLabel,
  PROFILE_CHANGE_CATEGORY_LABELS,
  PROFILE_CHANGE_STATUS_META,
} from '../../auth/profile.api';
import {
  adminApi,
  type AdminItMemberWorkRow,
  type AdminProfileChangeRequest,
  type AdminProfileChangeRequestCategory,
  type AdminProfileChangeRequestStatus,
  type AdminTicketsWorkReportResult,
  type AdminUser,
} from '../api/admin.api';

const CATEGORIES: AdminProfileChangeRequestCategory[] = [
  'PERSONAL_DETAILS',
  'ORGANIZATIONAL_UNIT',
  'ROLE_SCOPE',
  'CONTACT_INFO',
  'OTHER',
];

const STATUSES: AdminProfileChangeRequestStatus[] = [
  'OPEN',
  'IN_PROGRESS',
  'RESOLVED',
  'REJECTED',
];

interface TicketDraftState {
  status: AdminProfileChangeRequestStatus;
  assignedToUserId: string;
  resolutionNote: string;
}

function formatHours(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) {
    return '—';
  }
  if (hours < 1) {
    return `${Math.round(hours * 60)}m`;
  }
  return `${hours.toFixed(1)}h`;
}

export function AdminTicketsPanel() {
  const [tickets, setTickets] = useState<AdminProfileChangeRequest[]>([]);
  const [report, setReport] = useState<AdminTicketsWorkReportResult | null>(
    null,
  );
  const [assignees, setAssignees] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    '' | AdminProfileChangeRequestStatus
  >('');
  const [categoryFilter, setCategoryFilter] = useState<
    '' | AdminProfileChangeRequestCategory
  >('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Per-row edit drafts
  const [drafts, setDrafts] = useState<Record<number, TicketDraftState>>({});

  const loadAssignees = useCallback(async () => {
    try {
      const res = await adminApi.listUsers({ isActive: true, limit: 100 });
      setAssignees(
        res.data.filter(
          (u) => u.role?.code === 'ADMIN' || u.role?.code === 'RO_OFFICE',
        ),
      );
    } catch {
      // Non-blocking fallback
    }
  }, []);

  const loadTicketsAndReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const assignedNum = assigneeFilter ? Number(assigneeFilter) : undefined;
      const [ticketList, workReport] = await Promise.all([
        adminApi.listProfileChangeRequests({
          status: statusFilter || undefined,
          category: categoryFilter || undefined,
          assignedToUserId:
            assignedNum && assignedNum > 0 ? assignedNum : undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          search: search.trim() || undefined,
        }),
        adminApi.getTicketsWorkReport({
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          assignedToUserId:
            assignedNum && assignedNum > 0 ? assignedNum : undefined,
          category: categoryFilter || undefined,
        }),
      ]);

      setTickets(ticketList);
      setReport(workReport);
      setDrafts((prev) => {
        const next: Record<number, TicketDraftState> = {};
        for (const t of ticketList) {
          next[t.id] = prev[t.id]
            ? prev[t.id]
            : {
                status: t.status,
                assignedToUserId: t.assignedToUserId
                  ? String(t.assignedToUserId)
                  : '',
                resolutionNote: t.resolutionNote ?? t.adminNotes ?? '',
              };
        }
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load support tickets',
      );
    } finally {
      setLoading(false);
    }
  }, [
    assigneeFilter,
    categoryFilter,
    fromDate,
    search,
    statusFilter,
    toDate,
  ]);

  useEffect(() => {
    void loadAssignees();
  }, [loadAssignees]);

  useEffect(() => {
    void loadTicketsAndReport();
  }, [loadTicketsAndReport]);

  const assigneeOptions = useMemo(() => {
    const map = new Map<number, { id: number; label: string }>();
    for (const u of assignees) {
      map.set(u.id, {
        id: u.id,
        label: `${u.fullName} (${u.role?.code ?? 'STAFF'})`,
      });
    }
    for (const t of tickets) {
      if (t.assignedToUser && !map.has(t.assignedToUser.id)) {
        map.set(t.assignedToUser.id, {
          id: t.assignedToUser.id,
          label: t.assignedToUser.fullName,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label),
    );
  }, [assignees, tickets]);

  const updateDraft = (
    ticket: AdminProfileChangeRequest,
    patch: Partial<TicketDraftState>,
  ) => {
    setDrafts((prev) => {
      const current = prev[ticket.id] ?? {
        status: ticket.status,
        assignedToUserId: ticket.assignedToUserId
          ? String(ticket.assignedToUserId)
          : '',
        resolutionNote: ticket.resolutionNote ?? ticket.adminNotes ?? '',
      };
      return {
        ...prev,
        [ticket.id]: { ...current, ...patch },
      };
    });
  };

  const handleSaveTicket = async (ticket: AdminProfileChangeRequest) => {
    const draft = drafts[ticket.id] ?? {
      status: ticket.status,
      assignedToUserId: ticket.assignedToUserId
        ? String(ticket.assignedToUserId)
        : '',
      resolutionNote: ticket.resolutionNote ?? ticket.adminNotes ?? '',
    };

    setSavingId(ticket.id);
    setError(null);
    setNotice(null);
    try {
      const noteValue = draft.resolutionNote.trim() || null;
      const updated = await adminApi.updateProfileChangeRequest(ticket.id, {
        status: draft.status,
        assignedToUserId: draft.assignedToUserId
          ? Number(draft.assignedToUserId)
          : null,
        resolutionNote: noteValue,
        adminNotes: noteValue,
      });

      setDrafts((prev) => ({
        ...prev,
        [updated.id]: {
          status: updated.status,
          assignedToUserId: updated.assignedToUserId
            ? String(updated.assignedToUserId)
            : '',
          resolutionNote: updated.resolutionNote ?? updated.adminNotes ?? '',
        },
      }));
      setNotice(
        `Saved ${updated.ticketCode}: ${PROFILE_CHANGE_STATUS_META[updated.status].label}${updated.assignedToUser ? ` · Assigned to ${updated.assignedToUser.fullName}` : ''}.`,
      );
      await loadTicketsAndReport();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save ticket');
    } finally {
      setSavingId(null);
    }
  };

  const handleDownloadWorkReportCsv = () => {
    const rows = report?.memberSummary ?? [];
    const columns: CsvColumn<AdminItMemberWorkRow>[] = [
      { header: 'Member Name', value: (r) => r.fullName },
      { header: 'Email', value: (r) => r.email ?? '' },
      {
        header: 'Role',
        value: (r) => (r.roleCode ? ROLE_LABELS[r.roleCode] : ''),
      },
      { header: 'Total Assigned', value: (r) => r.totalAssigned },
      { header: 'Open', value: (r) => r.openCount },
      { header: 'In Progress', value: (r) => r.inProgressCount },
      { header: 'Resolved', value: (r) => r.resolvedCount },
      { header: 'Rejected', value: (r) => r.rejectedCount },
      {
        header: 'Avg Resolution (hrs)',
        value: (r) =>
          r.avgResolutionHours !== null ? r.avgResolutionHours.toFixed(2) : '',
      },
      {
        header: 'Personal Details',
        value: (r) => r.byCategory.PERSONAL_DETAILS,
      },
      {
        header: 'Org Unit Assignment',
        value: (r) => r.byCategory.ORGANIZATIONAL_UNIT,
      },
      { header: 'Role / Scope', value: (r) => r.byCategory.ROLE_SCOPE },
      { header: 'Contact Info', value: (r) => r.byCategory.CONTACT_INFO },
      { header: 'Other', value: (r) => r.byCategory.OTHER },
    ];
    const stamp = new Date().toISOString().slice(0, 10);
    downloadRowsAsCsv(`it-team-work-report-${stamp}.csv`, columns, rows);
  };

  const handleDownloadTicketsCsv = () => {
    const columns: CsvColumn<AdminProfileChangeRequest>[] = [
      { header: 'Ticket ID', value: (t) => t.ticketCode },
      { header: 'Status', value: (t) => t.status },
      {
        header: 'Category',
        value: (t) => getProfileCategoryLabel(t.requestCategory),
      },
      { header: 'Requester', value: (t) => t.user?.fullName ?? '' },
      { header: 'Requester Email', value: (t) => t.user?.email ?? '' },
      { header: 'Requested Details', value: (t) => t.requestedDetails ?? '' },
      { header: 'Reason', value: (t) => t.reason ?? '' },
      { header: 'Assigned To', value: (t) => t.assignedToUser?.fullName ?? 'Unassigned' },
      { header: 'Resolution Note', value: (t) => t.resolutionNote ?? t.adminNotes ?? '' },
      { header: 'Created At', value: (t) => t.createdAt },
      { header: 'Assigned At', value: (t) => t.assignedAt ?? '' },
      { header: 'Resolved At', value: (t) => t.resolvedAt ?? '' },
    ];
    const stamp = new Date().toISOString().slice(0, 10);
    downloadRowsAsCsv(`support-tickets-${stamp}.csv`, columns, tickets);
  };

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setCategoryFilter('');
    setAssigneeFilter('');
    setFromDate('');
    setToDate('');
  };

  const kpis = report?.kpis;

  return (
    <div className="space-y-3">
      {/* Compact KPI Row */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Total Tickets
            </span>
            <Ticket className="h-3.5 w-3.5 text-blue-600" />
          </div>
          <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
            {kpis?.totalTickets ?? tickets.length}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Open
            </span>
            <Clock className="h-3.5 w-3.5 text-amber-600" />
          </div>
          <p className="mt-1 text-base font-bold text-amber-700 tabular-nums">
            {kpis?.openTickets ?? 0}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              In Progress
            </span>
            <UserCheck className="h-3.5 w-3.5 text-blue-600" />
          </div>
          <p className="mt-1 text-base font-bold text-blue-700 tabular-nums">
            {kpis?.inProgressTickets ?? 0}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Resolved
            </span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <p className="mt-1 text-base font-bold text-emerald-700 tabular-nums">
            {kpis?.resolvedTickets ?? 0}
          </p>
        </div>

        <div
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-2xs"
          title="Open or In-Progress tickets currently without an assignee"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Active Unassigned
            </span>
            <Users className="h-3.5 w-3.5 text-slate-500" />
          </div>
          <p className="mt-1 text-base font-bold text-slate-800 tabular-nums">
            {kpis?.unassignedTickets ?? 0}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Avg Resolution
            </span>
            <ClipboardCheck className="h-3.5 w-3.5 text-indigo-600" />
          </div>
          <p className="mt-1 text-base font-bold text-indigo-700 tabular-nums">
            {formatHours(kpis?.avgResolutionHours ?? null)}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search TKT-code, user, details..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-52 rounded-md border border-slate-300 bg-white py-1 pr-2.5 pl-8 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as '' | AdminProfileChangeRequestStatus,
                )
              }
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {PROFILE_CHANGE_STATUS_META[s].label}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(
                  e.target.value as '' | AdminProfileChangeRequestCategory,
                )
              }
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {PROFILE_CHANGE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>

            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="max-w-[180px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Assignees</option>
              {assigneeOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <span>From</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                aria-label="From date"
                title="From date (start)"
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </label>
            <label className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <span>To</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                aria-label="To date"
                title="To date (end)"
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </label>

            {(search ||
              statusFilter ||
              categoryFilter ||
              assigneeFilter ||
              fromDate ||
              toDate) && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
              >
                <Filter className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadTicketsAndReport()}
              title="Refresh tickets and IT work summary"
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleDownloadTicketsCsv}
              disabled={tickets.length === 0}
              title="Download filtered ticket queue rows as CSV"
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Tickets CSV
            </button>
            <button
              type="button"
              onClick={handleDownloadWorkReportCsv}
              disabled={!report || report.memberSummary.length === 0}
              title="Download IT team workload & resolution summary CSV"
              className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white shadow-2xs hover:bg-blue-700 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              IT Summary CSV
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
          {notice}
        </div>
      )}

      {/* Tickets Queue */}
      <section className="rounded-lg border border-slate-200 bg-white shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
          <div>
            <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
              Support &amp; Change Request Tickets
            </h2>
            <p className="text-[11px] text-slate-500">
              Assign tickets to IT/Admin members, update status, and record
              resolution notes.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
            {tickets.length} {tickets.length === 1 ? 'ticket' : 'tickets'}
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
            Loading support tickets...
          </div>
        ) : tickets.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-slate-500">
            No support tickets match the selected filters.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {tickets.map((ticket) => {
              const draft = drafts[ticket.id] ?? {
                status: ticket.status,
                assignedToUserId: ticket.assignedToUserId
                  ? String(ticket.assignedToUserId)
                  : '',
                resolutionNote: ticket.resolutionNote ?? ticket.adminNotes ?? '',
              };
              const statusMeta = PROFILE_CHANGE_STATUS_META[ticket.status];
              const isSaving = savingId === ticket.id;
              return (
                <div
                  key={ticket.id}
                  className="flex flex-col gap-2.5 p-3 text-xs xl:flex-row xl:items-center xl:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-blue-700">
                        {ticket.ticketCode}
                      </span>
                      <Badge tone={statusMeta.tone} size="xs" rounded="md">
                        {statusMeta.label}
                      </Badge>
                      <Badge tone="slate" size="xs" rounded="md">
                        {getProfileCategoryLabel(ticket.requestCategory)}
                      </Badge>
                      <span className="font-semibold text-slate-900">
                        {ticket.user?.fullName ?? `User #${ticket.userId}`}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        ({ticket.user?.email})
                      </span>
                    </div>

                    <p className="font-medium text-slate-900">
                      {ticket.requestedDetails ||
                        getProfileCategoryLabel(ticket.requestCategory)}
                    </p>
                    {ticket.reason && (
                      <p className="text-[11px] text-slate-600">
                        <span className="font-semibold text-slate-500">
                          Reason:
                        </span>{' '}
                        {ticket.reason}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-slate-400 tabular-nums">
                      <span>Created: {formatDateTime(ticket.createdAt)}</span>
                      {ticket.assignedAt && (
                        <span>
                          Assigned: {formatDateTime(ticket.assignedAt)}
                        </span>
                      )}
                      {ticket.resolvedAt && (
                        <span className="text-emerald-600">
                          Resolved: {formatDateTime(ticket.resolvedAt)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center gap-1.5 xl:w-[540px] xl:justify-end">
                    <select
                      aria-label={`Assign ${ticket.ticketCode}`}
                      value={draft.assignedToUserId}
                      onChange={(e) =>
                        updateDraft(ticket, {
                          assignedToUserId: e.target.value,
                        })
                      }
                      className="max-w-[165px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {assigneeOptions.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Status ${ticket.ticketCode}`}
                      value={draft.status}
                      onChange={(e) =>
                        updateDraft(ticket, {
                          status: e.target
                            .value as AdminProfileChangeRequestStatus,
                        })
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {PROFILE_CHANGE_STATUS_META[s].label}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      placeholder="Resolution note..."
                      value={draft.resolutionNote}
                      onChange={(e) =>
                        updateDraft(ticket, { resolutionNote: e.target.value })
                      }
                      className="w-44 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:border-blue-500 focus:outline-none"
                    />

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleSaveTicket(ticket)}
                      className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      {isSaving ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Save className="h-3 w-3" />
                      )}
                      Save
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* IT Team Work Summary */}
      <section className="rounded-lg border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5">
          <div>
            <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
              IT Team Work &amp; Resolution Summary
            </h2>
            <p className="text-[11px] text-slate-500">
              Tickets handled, resolution counts, category distribution, and
              average turnaround per IT/Admin member.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadWorkReportCsv}
            disabled={!report || report.memberSummary.length === 0}
            title="Download IT team workload & resolution summary CSV"
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <Download className="h-3 w-3" />
            IT Summary CSV
          </button>
        </div>

        {!report ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500">
            Work summary unavailable.
          </div>
        ) : (
          <div className="space-y-3 p-3">
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-[10.5px] font-semibold tracking-wider text-slate-500 uppercase">
                  <tr>
                    <th className="px-2.5 py-2 text-left">IT / Admin Member</th>
                    <th className="px-2.5 py-2 text-right">Assigned</th>
                    <th className="px-2.5 py-2 text-right">Open</th>
                    <th className="px-2.5 py-2 text-right">In Progress</th>
                    <th className="px-2.5 py-2 text-right">Resolved</th>
                    <th className="px-2.5 py-2 text-right">Rejected</th>
                    <th className="px-2.5 py-2 text-right">Avg Time</th>
                    <th className="px-2.5 py-2 text-right">Personal</th>
                    <th className="px-2.5 py-2 text-right">Org Unit</th>
                    <th className="px-2.5 py-2 text-right">Role/Scope</th>
                    <th className="px-2.5 py-2 text-right">Contact</th>
                    <th className="px-2.5 py-2 text-right">Other</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {report.memberSummary.map((row) => (
                    <tr
                      key={row.assigneeUserId ?? 'unassigned'}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="px-2.5 py-2">
                        <div className="font-semibold text-slate-900">
                          {row.fullName}
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          {row.email
                            ? `${row.email} · ${row.roleCode ? ROLE_LABELS[row.roleCode] : ''}`
                            : 'Awaiting IT Assignment'}
                        </div>
                      </td>
                      <td className="px-2.5 py-2 text-right font-bold text-slate-900 tabular-nums">
                        {row.totalAssigned}
                      </td>
                      <td className="px-2.5 py-2 text-right font-semibold text-amber-700 tabular-nums">
                        {row.openCount}
                      </td>
                      <td className="px-2.5 py-2 text-right font-semibold text-blue-700 tabular-nums">
                        {row.inProgressCount}
                      </td>
                      <td className="px-2.5 py-2 text-right font-semibold text-emerald-700 tabular-nums">
                        {row.resolvedCount}
                      </td>
                      <td className="px-2.5 py-2 text-right font-semibold text-rose-700 tabular-nums">
                        {row.rejectedCount}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-[11px] text-slate-700 tabular-nums">
                        {formatHours(row.avgResolutionHours)}
                      </td>
                      <td className="px-2.5 py-2 text-right text-slate-600 tabular-nums">
                        {row.byCategory.PERSONAL_DETAILS}
                      </td>
                      <td className="px-2.5 py-2 text-right text-slate-600 tabular-nums">
                        {row.byCategory.ORGANIZATIONAL_UNIT}
                      </td>
                      <td className="px-2.5 py-2 text-right text-slate-600 tabular-nums">
                        {row.byCategory.ROLE_SCOPE}
                      </td>
                      <td className="px-2.5 py-2 text-right text-slate-600 tabular-nums">
                        {row.byCategory.CONTACT_INFO}
                      </td>
                      <td className="px-2.5 py-2 text-right text-slate-600 tabular-nums">
                        {row.byCategory.OTHER}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Category Breakdown Strip */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {report.categoryBreakdown.map((cat) => (
                <div
                  key={cat.category}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2"
                >
                  <p className="truncate text-[10.5px] font-semibold text-slate-700">
                    {getProfileCategoryLabel(cat.category)}
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums">
                    {cat.total} total{' '}
                    <span className="font-normal text-slate-500">
                      ({cat.resolved} resolved · {cat.pending} active)
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
