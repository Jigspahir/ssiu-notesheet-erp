import {
  Activity,
  Download,
  FileSpreadsheet,
  History,
  LogIn,
  Printer,
  RefreshCw,
  Search,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROLE_LABELS } from '../../../constants/notesheet.constants';
import {
  Badge,
  DataGrid,
  type DataGridColumn,
} from '../../../shared/components';
import type { RoleCode } from '../../../types/notesheet.types';
import { downloadRowsAsCsv, type CsvColumn } from '../../../utils/csv';
import { formatDateTime } from '../../../utils/formatters';
import {
  adminApi,
  type ActivityReportCategory,
  type AdminActivityFeedRow,
  type AdminActivityReportResult,
  type AdminRoleOption,
  type AdminUser,
  type AdminUserLoginSummaryRow,
} from '../api/admin.api';

type ReportTab = 'logins' | 'changes';

const CATEGORY_BADGE_META: Record<
  ActivityReportCategory,
  { label: string; tone: 'blue' | 'indigo' | 'emerald' }
> = {
  LOGIN: { label: 'LOGIN', tone: 'blue' },
  ADMIN_ACTION: { label: 'ADMIN_ACTION', tone: 'indigo' },
  NOTESHEET_CHANGE: { label: 'NOTESHEET_CHANGE', tone: 'emerald' },
};

export function AdminReportsPanel() {
  const [reportTab, setReportTab] = useState<ReportTab>('logins');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<AdminRoleOption[]>([]);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [userId, setUserId] = useState('');
  const [roleCode, setRoleCode] = useState<RoleCode | ''>('');
  const [actionType, setActionType] = useState<'ALL' | ActivityReportCategory>(
    'ALL',
  );
  const [search, setSearch] = useState('');

  const [report, setReport] = useState<AdminActivityReportResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      adminApi.listUsers({ limit: 100 }),
      adminApi.listRoles(),
    ])
      .then(([userRes, roleList]) => {
        setUsers(userRes.data);
        setRoles(roleList);
      })
      .catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getActivityReport({
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        userId: userId ? Number(userId) : undefined,
        roleCode: roleCode || undefined,
        actionType,
        search: search.trim() || undefined,
        limit: 300,
      });
      setReport(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load admin activity report',
      );
    } finally {
      setLoading(false);
    }
  }, [actionType, fromDate, roleCode, search, toDate, userId]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleDownloadCsv = () => {
    if (!report) return;
    const stamp = new Date().toISOString().slice(0, 10);

    if (reportTab === 'logins') {
      const cols: Array<CsvColumn<AdminUserLoginSummaryRow>> = [
        { header: 'User ID', value: (r) => r.userId },
        { header: 'Full Name', value: (r) => r.fullName },
        { header: 'Email', value: (r) => r.email },
        { header: 'Employee Code', value: (r) => r.employeeCode ?? '' },
        { header: 'Role', value: (r) => r.roleCode ?? '' },
        {
          header: 'Department',
          value: (r) =>
            r.departmentCode
              ? `${r.departmentCode} - ${r.departmentName ?? ''}`
              : 'Unassigned',
        },
        { header: 'Status', value: (r) => (r.isActive ? 'Active' : 'Inactive') },
        { header: 'Login Count', value: (r) => r.totalLogins },
        { header: 'Changes Logged', value: (r) => r.totalChangesLogged },
        {
          header: 'Last Login Time',
          value: (r) => (r.lastLoginAt ? formatDateTime(r.lastLoginAt) : 'Never'),
        },
      ];
      downloadRowsAsCsv(
        `erp-user-login-report-${stamp}.csv`,
        cols,
        report.userLoginSummary,
      );
      return;
    }

    const cols: Array<CsvColumn<AdminActivityFeedRow>> = [
      { header: 'Timestamp', value: (r) => formatDateTime(r.timestamp) },
      { header: 'Actor Name', value: (r) => r.actorName },
      { header: 'Actor Email', value: (r) => r.actorEmail ?? '' },
      { header: 'Actor Role', value: (r) => r.actorRole ?? '' },
      { header: 'Category', value: (r) => r.category },
      { header: 'Action', value: (r) => r.action },
      { header: 'Target / Outward No.', value: (r) => r.targetLabel },
      { header: 'Details (Before -> After)', value: (r) => r.details },
      { header: 'Source', value: (r) => r.source },
      { header: 'IP Address', value: (r) => r.ipAddress ?? '' },
    ];
    downloadRowsAsCsv(
      `erp-activity-changes-report-${stamp}.csv`,
      cols,
      report.activityFeed,
    );
  };

  const loginColumns = useMemo<Array<DataGridColumn<AdminUserLoginSummaryRow>>>(
    () => [
      {
        key: 'userId',
        header: '#',
        align: 'center',
        className: 'w-10 text-slate-500 tabular-nums',
        render: (row) => row.userId,
      },
      {
        key: 'user',
        header: 'User',
        render: (row) => (
          <div>
            <span className="font-semibold text-slate-900">{row.fullName}</span>
            <p className="text-[11px] text-slate-500">{row.email}</p>
          </div>
        ),
      },
      {
        key: 'roleCode',
        header: 'Role',
        render: (row) =>
          row.roleCode ? (
            <span title={ROLE_LABELS[row.roleCode]}>
              <Badge
                tone={row.roleCode === 'ADMIN' ? 'indigo' : 'slate'}
                size="xs"
                rounded="md"
              >
                {row.roleCode}
              </Badge>
            </span>
          ) : (
            <span className="text-slate-400">—</span>
          ),
      },
      {
        key: 'department',
        header: 'Department',
        render: (row) =>
          row.departmentCode ? (
            <span className="text-slate-700">
              {row.departmentCode} — {row.departmentName}
            </span>
          ) : (
            <span className="text-slate-400">Unassigned</span>
          ),
      },
      {
        key: 'status',
        header: 'Status',
        align: 'center',
        render: (row) => (
          <Badge
            tone={row.isActive ? 'emerald' : 'rose'}
            size="xs"
            rounded="md"
          >
            {row.isActive ? 'Active' : 'Inactive'}
          </Badge>
        ),
      },
      {
        key: 'totalLogins',
        header: 'Login Count',
        align: 'right',
        className: 'font-bold text-blue-700 tabular-nums',
        render: (row) => row.totalLogins,
      },
      {
        key: 'totalChangesLogged',
        header: 'Changes',
        align: 'right',
        className: 'font-semibold text-slate-800 tabular-nums',
        render: (row) => row.totalChangesLogged,
      },
      {
        key: 'lastLoginAt',
        header: 'Last Login Time',
        className: 'text-[11px] text-slate-600 tabular-nums',
        render: (row) =>
          row.lastLoginAt ? formatDateTime(row.lastLoginAt) : 'Never',
      },
    ],
    [],
  );

  const feedColumns = useMemo<Array<DataGridColumn<AdminActivityFeedRow>>>(
    () => [
      {
        key: 'timestamp',
        header: 'Timestamp',
        className: 'text-[11px] text-slate-600 tabular-nums whitespace-nowrap',
        render: (row) => formatDateTime(row.timestamp),
      },
      {
        key: 'actor',
        header: 'Actor',
        render: (row) => (
          <div>
            <span className="font-semibold text-slate-900">{row.actorName}</span>
            <p className="text-[10.5px] text-slate-500">
              {[row.actorEmail, row.actorRole].filter(Boolean).join(' · ') || '—'}
            </p>
          </div>
        ),
      },
      {
        key: 'category',
        header: 'Category',
        render: (row) => {
          const meta = CATEGORY_BADGE_META[row.category];
          return (
            <Badge tone={meta.tone} size="xs" rounded="md">
              {meta.label}
            </Badge>
          );
        },
      },
      {
        key: 'action',
        header: 'Action',
        className: 'font-mono text-[11px] font-semibold text-slate-800',
        render: (row) => row.action,
      },
      {
        key: 'target',
        header: 'Target / Outward No.',
        render: (row) =>
          row.notesheetId ? (
            <Link
              to={`/notesheets/${row.notesheetId}`}
              className="font-mono text-[11.5px] font-semibold text-blue-700 hover:underline"
            >
              {row.targetLabel}
            </Link>
          ) : (
            <span className="font-mono text-[11px] text-slate-700">
              {row.targetLabel}
            </span>
          ),
      },
      {
        key: 'details',
        header: 'Details (Before -> After)',
        className: 'max-w-[380px]',
        render: (row) => (
          <p className="text-[11px] text-slate-700 whitespace-normal">
            {row.details}
          </p>
        ),
      },
    ],
    [],
  );

  const kpis = report?.kpis;
  const loginRows = report?.userLoginSummary ?? [];
  const feedRows = report?.activityFeed ?? [];

  return (
    <div className="space-y-3">
      {/* Print-only Header */}
      <div className="hidden border-b border-slate-300 pb-2 print:block">
        <h2 className="text-sm font-bold text-slate-900">
          Swarrnim Startup &amp; Innovation University — ERP Admin Activity,
          Login &amp; Change Report
        </h2>
        <p className="text-[11px] text-slate-600">
          Period: {fromDate || 'All Time'} to {toDate || 'Present'} &middot;
          Category: {actionType} &middot; Generated:{' '}
          {formatDateTime(new Date().toISOString())}
        </p>
      </div>

      {/* Filters & Export Toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs print:hidden">
        <div className="flex flex-1 flex-wrap items-end gap-2">
          <div>
            <label className="mb-0.5 block text-[10.5px] font-semibold text-slate-500">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-0.5 block text-[10.5px] font-semibold text-slate-500">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-0.5 block text-[10.5px] font-semibold text-slate-500">
              User
            </label>
            <select
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="max-w-[175px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Users</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-0.5 block text-[10.5px] font-semibold text-slate-500">
              Role
            </label>
            <select
              value={roleCode}
              onChange={(e) => setRoleCode(e.target.value as RoleCode | '')}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Roles</option>
              {roles.map((r) => (
                <option key={r.id} value={r.code}>
                  {r.code}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-0.5 block text-[10.5px] font-semibold text-slate-500">
              Category
            </label>
            <select
              value={actionType}
              onChange={(e) =>
                setActionType(
                  e.target.value as 'ALL' | ActivityReportCategory,
                )
              }
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">All Events</option>
              <option value="LOGIN">Logins Only</option>
              <option value="ADMIN_ACTION">Admin Changes</option>
              <option value="NOTESHEET_CHANGE">Notesheet Changes</option>
            </select>
          </div>

          <div className="min-w-[170px] flex-1">
            <label className="mb-0.5 block text-[10.5px] font-semibold text-slate-500">
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, email, outward no., diff..."
                className="w-full rounded-md border border-slate-300 bg-white py-1 pr-2.5 pl-8 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void loadReport()}
            title="Refresh report"
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>

          <button
            type="button"
            disabled={!report || loading}
            onClick={handleDownloadCsv}
            title={
              reportTab === 'logins'
                ? 'Export User Login & Usage rows as CSV'
                : 'Export All Changes & Audit rows as CSV'
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-blue-700 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-start justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs">
          <div>
            <span className="text-[10.5px] font-semibold tracking-wide text-slate-500 uppercase">
              Total Logins in Period
            </span>
            <p className="mt-0.5 text-xl font-extrabold text-blue-700 tabular-nums">
              {loading ? '—' : kpis?.totalLoginsInPeriod ?? 0}
            </p>
            <span className="block text-[11px] text-slate-500">
              Recorded sign-in events
            </span>
          </div>
          <div className="flex h-7 w-7 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-600">
            <LogIn className="h-3.5 w-3.5" />
          </div>
        </div>

        <div className="flex items-start justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs">
          <div>
            <span className="text-[10.5px] font-semibold tracking-wide text-slate-500 uppercase">
              Active Users Logged In
            </span>
            <p className="mt-0.5 text-xl font-extrabold text-emerald-700 tabular-nums">
              {loading ? '—' : kpis?.activeUsersLoggedIn ?? 0}
            </p>
            <span className="block text-[11px] text-slate-500">
              Distinct active accounts in period
            </span>
          </div>
          <div className="flex h-7 w-7 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-600">
            <UserCheck className="h-3.5 w-3.5" />
          </div>
        </div>

        <div className="flex items-start justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs">
          <div>
            <span className="text-[10.5px] font-semibold tracking-wide text-slate-500 uppercase">
              Total Changes Logged
            </span>
            <p className="mt-0.5 text-xl font-extrabold text-indigo-700 tabular-nums">
              {loading ? '—' : kpis?.totalChangesLogged ?? 0}
            </p>
            <span className="block text-[11px] text-slate-500">
              Admin + notesheet mutations
            </span>
          </div>
          <div className="flex h-7 w-7 items-center justify-center rounded-md border border-indigo-200 bg-indigo-50 text-indigo-600">
            <Activity className="h-3.5 w-3.5" />
          </div>
        </div>

        <div className="flex items-start justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs">
          <div className="min-w-0 pr-2">
            <span className="text-[10.5px] font-semibold tracking-wide text-slate-500 uppercase">
              Top Active User
            </span>
            <p className="mt-0.5 truncate text-sm font-extrabold text-slate-900">
              {loading
                ? '—'
                : kpis?.topActiveUser?.fullName ?? 'No activity yet'}
            </p>
            <span className="block truncate text-[11px] text-slate-500">
              {kpis?.topActiveUser
                ? `${kpis.topActiveUser.loginCount} login(s) · ${kpis.topActiveUser.changeCount} change(s)`
                : 'Awaiting activity in range'}
            </span>
          </div>
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-amber-200 bg-amber-50 text-amber-600">
            <Trophy className="h-3.5 w-3.5" />
          </div>
        </div>
      </div>

      {/* Report Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 print:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setReportTab('logins')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              reportTab === 'logins'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            User Login &amp; Usage Report ({loginRows.length})
          </button>
          <button
            type="button"
            onClick={() => setReportTab('changes')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              reportTab === 'changes'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            All Changes &amp; Audit Report ({feedRows.length})
          </button>
        </div>

        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
          <FileSpreadsheet className="h-3.5 w-3.5" />
          CSV exports the active report view
        </span>
      </div>

      {/* Active Report Table */}
      {reportTab === 'logins' ? (
        <DataGrid
          compact
          columns={loginColumns}
          data={loginRows}
          rowKey={(row) => row.userId}
          loading={loading}
          emptyTitle="No users match current filters"
          emptyDescription="Adjust date, role, user, or search filters."
        />
      ) : (
        <DataGrid
          compact
          nowrapCells={false}
          columns={feedColumns}
          data={feedRows}
          rowKey={(row) => row.id}
          loading={loading}
          emptyTitle="No login or change events found"
          emptyDescription="Try widening the date range or switching category to All Events."
        />
      )}
    </div>
  );
}
