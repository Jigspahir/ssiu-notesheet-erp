import {
  CheckCircle2,
  Edit3,
  Eye,
  FilePlus2,
  FileSpreadsheet,
  History,
  Inbox,
  Layers,
  Lock,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  PRIORITY_OPTIONS,
  ROLE_LABELS,
  STATUS_BADGE_META,
} from '../../../constants/notesheet.constants';
import { useAuth } from '../../../context/AuthContext';
import {
  Badge,
  DataGrid,
  Modal,
  StatusBadge,
  TooltipButton,
  type DataGridColumn,
  type DataGridSortState,
} from '../../../shared/components';
import type {
  DepartmentOption,
  Notesheet,
  NotesheetPriority,
  NotesheetStatus,
} from '../../../types/notesheet.types';
import { downloadRowsAsCsv, type CsvColumn } from '../../../utils/csv';
import {
  formatCurrencyINR,
  formatDate,
  formatDepartmentLabel,
} from '../../../utils/formatters';
import { getNotesheetRoutingStatus } from '../../../utils/routing-status';
import { useDebouncedValue } from '../../../utils/use-debounced-value';
import { notesheetsApi } from '../api/notesheets.api';
import { WorkflowActionModal } from '../components/WorkflowActionModal';

type QueueTab = 'inbox' | 'all' | 'drafts' | 'completed' | 'prior';

const BASE_QUEUE_TABS: Array<{ key: QueueTab; label: string }> = [
  { key: 'inbox', label: 'Action Required' },
  { key: 'all', label: 'All Notesheets' },
  { key: 'drafts', label: 'Drafts' },
  { key: 'completed', label: 'Sanctioned' },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

function parseQueueTab(value: string | null, canViewPriorHistory = false): QueueTab {
  if (
    value === 'inbox' ||
    value === 'all' ||
    value === 'drafts' ||
    value === 'completed'
  ) {
    return value;
  }
  if (value === 'prior' && canViewPriorHistory) {
    return 'prior';
  }
  return 'inbox';
}

function parseStatusFilter(value: string | null): NotesheetStatus | '' {
  if (value && value in STATUS_BADGE_META) {
    return value as NotesheetStatus;
  }
  return '';
}

function sortNotesheets(
  rows: Notesheet[],
  sort: DataGridSortState | null,
): Notesheet[] {
  if (!sort) return rows;
  const dir = sort.direction === 'asc' ? 1 : -1;

  return [...rows].sort((a, b) => {
    switch (sort.key) {
      case 'outwardNumber':
        return (
          (a.outwardNumber ?? '').localeCompare(b.outwardNumber ?? '') * dir
        );
      case 'date': {
        const ta = new Date(a.submittedAt ?? a.createdAt).getTime();
        const tb = new Date(b.submittedAt ?? b.createdAt).getTime();
        return (ta - tb) * dir;
      }
      case 'amount': {
        const aa = a.hasFinancialExpenditure ? Number(a.requestedAmount ?? 0) : -1;
        const ab = b.hasFinancialExpenditure ? Number(b.requestedAmount ?? 0) : -1;
        return (aa - ab) * dir;
      }
      case 'status':
        return a.status.localeCompare(b.status) * dir;
      default:
        return 0;
    }
  });
}

export function NotesheetsListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, scope } = useAuth();

  const canViewPriorHistory = Boolean(user?.canViewPriorHistory);
  const urlTab = parseQueueTab(searchParams.get('tab'), canViewPriorHistory);
  const urlStatus = parseStatusFilter(searchParams.get('status'));

  const [tab, setTab] = useState<QueueTab>(urlTab);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [statusFilter, setStatusFilter] = useState<NotesheetStatus | ''>(
    urlStatus,
  );
  const [priorityFilter, setPriorityFilter] = useState<NotesheetPriority | ''>('');
  const [instituteFilter, setInstituteFilter] = useState<string>('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [sort, setSort] = useState<DataGridSortState | null>(null);

  useEffect(() => {
    setTab(urlTab);
    setStatusFilter(urlStatus);
    setPage(1);
  }, [urlTab, urlStatus]);

  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [items, setItems] = useState<Notesheet[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 25, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Notesheet | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [approveTarget, setApproveTarget] = useState<Notesheet | null>(null);

  const canFilterDepartments = Boolean(
    scope?.isUniversityWide ||
      scope?.isSuperAdmin ||
      scope?.accessScope === 'ALL_ACADEMIC' ||
      scope?.accessScope === 'INSTITUTE',
  );
  const canCreateNotesheet =
    user?.role === 'ADMIN' || user?.permissions?.notesheets?.create !== false;

  useEffect(() => {
    notesheetsApi.listDepartments().then(setDepartments).catch(() => {});
  }, []);

  const instituteOptions = useMemo(
    () => departments.filter((d) => d.type === 'INSTITUTE'),
    [departments],
  );

  const filteredDepartmentOptions = useMemo(() => {
    const nonInstitutes = departments.filter((d) => d.type !== 'INSTITUTE');
    const base = nonInstitutes.length > 0 ? nonInstitutes : departments;
    if (!instituteFilter) return base;
    const matched = base.filter(
      (d) => d.parentId === Number(instituteFilter),
    );
    return matched.length > 0 ? matched : base;
  }, [departments, instituteFilter]);

  const fetchNotesheets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const isPriorTab = tab === 'prior' && canViewPriorHistory;
      const effectiveStatus =
        tab === 'drafts'
          ? 'DRAFT'
          : tab === 'completed'
            ? 'APPROVED'
            : statusFilter || undefined;

      const res = await notesheetsApi.list({
        inboxOnly: tab === 'inbox' ? true : undefined,
        scope: isPriorTab ? 'prior' : undefined,
        status: effectiveStatus,
        priority: priorityFilter || undefined,
        instituteId:
          canFilterDepartments && instituteFilter
            ? Number(instituteFilter)
            : undefined,
        departmentId:
          canFilterDepartments && departmentFilter
            ? Number(departmentFilter)
            : undefined,
        search: debouncedSearch.trim() || undefined,
        page,
        limit: pageSize,
      });
      setItems(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load notesheets',
      );
    } finally {
      setLoading(false);
    }
  }, [
    canViewPriorHistory,
    tab,
    statusFilter,
    priorityFilter,
    instituteFilter,
    departmentFilter,
    canFilterDepartments,
    debouncedSearch,
    page,
    pageSize,
  ]);

  useEffect(() => {
    void fetchNotesheets();
  }, [fetchNotesheets]);

  const sortedItems = useMemo(
    () => sortNotesheets(items, sort),
    [items, sort],
  );

  const handleTabChange = (nextTab: QueueTab) => {
    setTab(nextTab);
    setStatusFilter('');
    setPage(1);
    setSearchParams(
      nextTab === 'inbox' ? {} : { tab: nextTab },
      { replace: true },
    );
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await notesheetsApi.softDelete(deleteTarget.id);
      setDeleteTarget(null);
      await fetchNotesheets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete draft');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    const csvColumns: Array<CsvColumn<Notesheet>> = [
      { header: '#', value: (_r, idx) => (page - 1) * pageSize + idx + 1 },
      { header: 'Outward No.', value: (r) => r.outwardNumber ?? 'Draft' },
      { header: 'R.O Inward No.', value: (r) => r.inwardNumber ?? '—' },
      { header: 'Date', value: (r) => formatDate(r.submittedAt ?? r.createdAt) },
      { header: 'Subject', value: (r) => r.subject },
      {
        header: 'Department',
        value: (r) => r.department?.name ?? `Dept #${r.departmentId}`,
      },
      {
        header: 'Initiated By',
        value: (r) => r.initiatorUser?.fullName ?? `User #${r.initiatorUserId}`,
      },
      {
        header: 'Amount (INR)',
        value: (r) =>
          r.hasFinancialExpenditure && r.requestedAmount
            ? Number(r.requestedAmount).toFixed(2)
            : '—',
      },
      { header: 'Version', value: (r) => `v${r.version}` },
      { header: 'Current Stage', value: (r) => r.currentStepRole ?? '—' },
      { header: 'Status', value: (r) => STATUS_BADGE_META[r.status].label },
    ];
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadRowsAsCsv(`notesheets-${tab}-${dateStamp}.csv`, csvColumns, sortedItems);
  };

  const columns = useMemo<Array<DataGridColumn<Notesheet>>>(
    () => [
      {
        key: 'srNo',
        header: '#',
        align: 'center',
        className: 'w-8 text-slate-500 tabular-nums',
        render: (_row, idx) => (page - 1) * pageSize + idx + 1,
      },
      {
        key: 'outwardNumber',
        header: 'Outward No.',
        sortable: true,
        sticky: 'left',
        className: 'min-w-[125px]',
        render: (row) =>
          row.outwardNumber ? (
            <span className="font-mono text-[12px] font-bold text-blue-700">
              {row.outwardNumber}
            </span>
          ) : (
            <span className="text-[11.5px] italic text-slate-400">Draft</span>
          ),
      },
      {
        key: 'inwardNumber',
        header: 'R.O Inward',
        className: 'min-w-[130px]',
        render: (row) => {
          const routingInfo = getNotesheetRoutingStatus(row);
          if (routingInfo.inwardState === 'INWARDED') {
            return (
              <span className="inline-flex items-center rounded border border-purple-200 bg-purple-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-purple-800">
                Inwarded: {row.inwardNumber}
              </span>
            );
          }
          if (routingInfo.inwardState === 'PENDING') {
            return (
              <Badge tone="amber" size="xs" rounded="md">
                Inward Pending (R.O)
              </Badge>
            );
          }
          return <span className="text-[11px] text-slate-400">Not Assigned</span>;
        },
      },
      {
        key: 'date',
        header: 'Date',
        sortable: true,
        className: 'tabular-nums text-slate-600',
        render: (row) => formatDate(row.submittedAt ?? row.createdAt),
      },
      {
        key: 'subject',
        header: 'Subject',
        className: 'max-w-[180px]',
        render: (row) => (
          <div className="space-y-0.5" title={row.subject}>
            <div className="flex items-center gap-1.5">
              {(row.priority === 'HIGH' || row.priority === 'URGENT') && (
                <span
                  title={`Priority: ${row.priority}`}
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    row.priority === 'URGENT' ? 'bg-rose-500' : 'bg-amber-500'
                  }`}
                />
              )}
              <span className="truncate font-semibold text-slate-900">
                {row.subject}
              </span>
            </div>
            {(row.routingMode === 'DIRECT_TO_REGISTRAR' ||
              row.coInitiatorUser ||
              row.targetUnit) && (
              <div className="flex flex-wrap items-center gap-1">
                {row.routingMode === 'DIRECT_TO_REGISTRAR' && (
                  <span className="rounded bg-amber-50 px-1 py-0.2 text-[9.5px] font-semibold text-amber-800 ring-1 ring-amber-200">
                    Direct to R.O
                  </span>
                )}
                {row.coInitiatorUser && (
                  <span className="rounded bg-slate-100 px-1 py-0.2 text-[9.5px] font-medium text-slate-600">
                    Joint
                  </span>
                )}
                {row.targetUnit && (
                  <span className="truncate text-[10px] text-slate-500">
                    &rarr; {row.targetUnit.code}
                  </span>
                )}
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'department',
        header: 'Department',
        className: 'max-w-[130px]',
        render: (row) => (
          <span
            className="block truncate text-slate-700"
            title={row.department?.name ?? `Dept #${row.departmentId}`}
          >
            {row.department?.name ?? `Dept #${row.departmentId}`}
          </span>
        ),
      },
      {
        key: 'initiator',
        header: 'Initiated By',
        className: 'max-w-[120px]',
        render: (row) => (
          <span
            className="block truncate text-slate-700"
            title={row.initiatorUser?.fullName ?? `User #${row.initiatorUserId}`}
          >
            {row.initiatorUser?.fullName ?? `User #${row.initiatorUserId}`}
          </span>
        ),
      },
      {
        key: 'amount',
        header: 'Amount (₹)',
        align: 'right',
        sortable: true,
        className: 'tabular-nums font-medium text-slate-800',
        render: (row) =>
          row.hasFinancialExpenditure && row.requestedAmount ? (
            formatCurrencyINR(row.requestedAmount)
          ) : (
            <span className="text-slate-400">—</span>
          ),
      },
      {
        key: 'version',
        header: 'Ver.',
        align: 'center',
        className: 'w-14',
        render: (row) => (
          <Badge tone="slate" size="xs" rounded="md">
            v{row.version}
          </Badge>
        ),
      },
      {
        key: 'currentStepRole',
        header: 'Stage & Routing',
        headerTitle: 'Current Stage & Routing Channel',
        className: 'min-w-[175px] max-w-[220px]',
        render: (row) => {
          const routingInfo = getNotesheetRoutingStatus(row);
          return (
            <div className="space-y-0.5" title={routingInfo.channelSummary}>
              {routingInfo.isPostSanctionRoFollowUp ? (
                <Badge
                  size="xs"
                  rounded="md"
                  tone={user?.role === 'RO_OFFICE' ? 'emerald' : 'slate'}
                >
                  {routingInfo.stageBadgeLabel}
                </Badge>
              ) : row.currentStepRole ? (
                <Badge
                  size="xs"
                  rounded="md"
                  tone={row.currentStepRole === user?.role ? 'indigo' : 'slate'}
                >
                  {routingInfo.stageBadgeLabel}
                </Badge>
              ) : (
                <span className="text-slate-400">—</span>
              )}
              <p className="truncate text-[10.5px] text-slate-500">
                {routingInfo.channelSummary}
              </p>
            </div>
          );
        },
      },
      {
        key: 'status',
        header: 'Status',
        sortable: true,
        render: (row) => <StatusBadge status={row.status} size="xs" />,
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        sticky: 'right',
        render: (row) => {
          const isPriorTab = tab === 'prior';
          const isTerminal =
            row.status === 'APPROVED' ||
            row.status === 'COMPLETED' ||
            row.status === 'CANCELLED';
          const isInitiator = row.initiatorUserId === user?.userId;
          const isReturned =
            row.status === 'CHANGES_REQUESTED' || row.status === 'REJECTED';
          const isCurrentOwner =
            Boolean(user?.role) && row.currentStepRole === user?.role;

          const canReviewerAct =
            !isPriorTab &&
            !isTerminal &&
            row.status !== 'DRAFT' &&
            isCurrentOwner &&
            !(isReturned && isInitiator);
          const canEdit =
            !isPriorTab &&
            isInitiator &&
            (row.status === 'DRAFT' || (isReturned && isCurrentOwner));
          const canDelete =
            !isPriorTab &&
            row.status === 'DRAFT' &&
            (isInitiator || user?.role === 'ADMIN');
          const scopeQuery = isPriorTab ? '?scope=prior' : '';

          return (
            <div className="flex items-center justify-end gap-0.5">
              {isPriorTab && (
                <Badge tone="slate" size="xs" rounded="md">
                  Read-Only
                </Badge>
              )}
              <TooltipButton
                tooltip={isPriorTab ? 'View Details (Read-Only)' : 'View Details'}
                onClick={() => navigate(`/notesheets/${row.id}${scopeQuery}`)}
              >
                <Eye className="h-3.5 w-3.5 text-blue-600" />
              </TooltipButton>

              {canReviewerAct && (
                <TooltipButton
                  tooltip={
                    user?.role === 'VICE_PRESIDENT'
                      ? 'Grant Final Sanction & Approval'
                      : 'Endorse & Forward'
                  }
                  onClick={() => setApproveTarget(row)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                </TooltipButton>
              )}

              {canEdit && (
                <TooltipButton
                  tooltip={
                    row.status === 'DRAFT' ? 'Edit Draft' : 'Revise & Resubmit'
                  }
                  onClick={() => navigate(`/notesheets/${row.id}/edit`)}
                >
                  <Edit3 className="h-3.5 w-3.5 text-amber-600" />
                </TooltipButton>
              )}

              <TooltipButton
                tooltip="Print / Export PDF"
                onClick={() => navigate(`/notesheets/${row.id}/print${scopeQuery}`)}
              >
                <Printer className="h-3.5 w-3.5 text-slate-600" />
              </TooltipButton>

              {canDelete && (
                <TooltipButton
                  tooltip="Delete Draft"
                  onClick={() => setDeleteTarget(row)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                </TooltipButton>
              )}
            </div>
          );
        },
      },
    ],
    [navigate, page, pageSize, tab, user?.role, user?.userId],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h1 className="text-base font-bold text-slate-900">
            Notesheets Queue &amp; Registry
          </h1>
          <p className="text-xs text-slate-500">
            Role: <strong>{user ? ROLE_LABELS[user.role] : '—'}</strong> &bull;{' '}
            {scope?.isUniversityWide || scope?.isSuperAdmin
              ? 'University-wide scope (all departments)'
              : user?.accessScope === 'ALL_ACADEMIC'
                ? 'All Academic Institutes & Departments'
                : user
                  ? `Scoped to ${formatDepartmentLabel(user)}`
                  : 'Scoped to Department'}
          </p>
        </div>

        {canCreateNotesheet && (
          <Link
            to="/notesheets/new"
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            Create Notesheet
          </Link>
        )}
      </div>

      {/* Queue Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
        {(canViewPriorHistory
          ? [
              ...BASE_QUEUE_TABS,
              { key: 'prior' as QueueTab, label: 'Prior History (Read-Only)' },
            ]
          : BASE_QUEUE_TABS
        ).map((t) => {
          const isActive = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => handleTabChange(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                isActive
                  ? t.key === 'prior'
                    ? 'bg-slate-800 text-white shadow-2xs'
                    : 'bg-blue-600 text-white shadow-2xs'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.key === 'inbox' && <Inbox className="h-3.5 w-3.5" />}
              {t.key === 'all' && <Layers className="h-3.5 w-3.5" />}
              {t.key === 'completed' && <CheckCircle2 className="h-3.5 w-3.5" />}
              {t.key === 'prior' && <History className="h-3.5 w-3.5" />}
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'prior' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 shrink-0 text-slate-600" />
            <span>
              <strong>Prior Assignment History (Read-Only):</strong> Displaying
              notesheets strictly from your previous unit assignment period(s).
              Workflow approvals, edits, and routing actions are disabled.
            </span>
          </div>
          <Badge tone="slate" size="xs" rounded="md">
            Read-Only
          </Badge>
        </div>
      )}

      {/* Compact Filter Bar + CSV Export */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search notesheet no., subject, initiator..."
            className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-2.5 pl-8 text-xs focus:border-blue-500 focus:outline-none"
          />
        </div>

        <select
          disabled={tab === 'drafts' || tab === 'completed'}
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as NotesheetStatus | '');
            setPage(1);
          }}
          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:w-36 disabled:bg-slate-100 focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Statuses</option>
          {Object.entries(STATUS_BADGE_META).map(([key, val]) => (
            <option key={key} value={key}>
              {val.label}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value as NotesheetPriority | '');
            setPage(1);
          }}
          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:w-34 focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Priorities</option>
          {PRIORITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {canFilterDepartments ? (
          <>
            {instituteOptions.length > 0 && (
              <select
                aria-label="Filter by institute"
                value={instituteFilter}
                onChange={(e) => {
                  setInstituteFilter(e.target.value);
                  setDepartmentFilter('');
                  setPage(1);
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:w-44 focus:border-blue-500 focus:outline-none"
              >
                <option value="">All Institutes</option>
                {instituteOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    [{d.code}] {d.name}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:w-48 focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Departments</option>
              {filteredDepartmentOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.code}] {d.name}
                </option>
              ))}
            </select>
          </>
        ) : (
          <div
            className="flex max-w-full items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11.5px] font-medium text-slate-600 sm:max-w-[235px]"
            title={user ? formatDepartmentLabel(user) : undefined}
          >
            <span className="truncate">
              {user ? formatDepartmentLabel(user) : 'Department Scoped'}
            </span>
          </div>
        )}

        <button
          type="button"
          disabled={sortedItems.length === 0}
          onClick={handleExportCsv}
          className="ml-auto inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      {/* Excel-Style Enterprise DataGrid */}
      <DataGrid
        columns={columns}
        data={sortedItems}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        sort={sort}
        onSortChange={setSort}
        emptyTitle={
          tab === 'inbox'
            ? 'No notesheets awaiting your action'
            : 'No official notesheets found'
        }
        emptyDescription={
          tab === 'inbox'
            ? 'Submitted notesheets routed to your role will appear here.'
            : 'Create a new official notesheet or adjust your search and filter criteria.'
        }
        onRowClick={(row) => navigate(`/notesheets/${row.id}`)}
        pagination={{
          page: meta.page,
          pageSize,
          pageSizeOptions: PAGE_SIZE_OPTIONS,
          totalPages: meta.totalPages,
          total: meta.total,
          onPageChange: setPage,
          onPageSizeChange: (nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          },
        }}
      />

      {/* Quick Approve / Final Sanction Modal */}
      {user && (
        <WorkflowActionModal
          open={Boolean(approveTarget)}
          action="APPROVE"
          actorRole={user.role}
          hasFinancialExpenditure={Boolean(approveTarget?.hasFinancialExpenditure)}
          requestedAmount={approveTarget?.requestedAmount ?? null}
          notesheet={approveTarget}
          onClose={() => setApproveTarget(null)}
          onConfirm={async (payload) => {
            if (!approveTarget) return;
            await notesheetsApi.performAction(approveTarget.id, payload);
            await fetchNotesheets();
          }}
        />
      )}

      {/* Delete Draft Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Draft Notesheet"
        subtitle="Only draft notesheets can be soft-deleted."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="rounded-md bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {deleting ? 'Deleting...' : 'Confirm Delete'}
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          Are you sure you want to delete draft{' '}
          <strong>{deleteTarget?.subject}</strong>?
        </p>
      </Modal>
    </div>
  );
}
