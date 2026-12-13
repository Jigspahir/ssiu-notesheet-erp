import { FileText, History, RefreshCw, Search, Shield } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { HISTORY_ACTION_LABELS } from '../../../constants/notesheet.constants';
import {
  Badge,
  DataGrid,
  type DataGridColumn,
} from '../../../shared/components';
import { formatDateTime } from '../../../utils/formatters';
import {
  adminApi,
  type AdminAuditLogRecord,
  type AdminNotesheetHistoryRecord,
  type AdminUser,
} from '../api/admin.api';

type LogTab = 'audit' | 'history';

const AUDIT_ACTIONS = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'SOFT_DELETE',
  'LOGIN',
  'WORKFLOW_TRANSITION',
  'SEQUENCE_INCREMENT',
] as const;

function formatJsonValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

function summarizeAuditDiff(row: AdminAuditLogRecord): string[] {
  const oldVals = row.oldValues ?? {};
  const newVals = row.newValues ?? {};
  const keys = Array.from(
    new Set([...Object.keys(oldVals), ...Object.keys(newVals)]),
  );
  if (keys.length === 0) return [];

  if (row.oldValues && row.newValues) {
    const diffs = keys
      .filter(
        (k) => JSON.stringify(oldVals[k]) !== JSON.stringify(newVals[k]),
      )
      .map(
        (k) =>
          `${k}: ${formatJsonValue(oldVals[k])} -> ${formatJsonValue(newVals[k])}`,
      );
    if (diffs.length > 0) return diffs.slice(0, 4);
  }

  return keys
    .slice(0, 4)
    .map((k) => `${k}: ${formatJsonValue(newVals[k] ?? oldVals[k])}`);
}

export function AdminLogsPanel() {
  const [activeTab, setActiveTab] = useState<LogTab>('audit');
  const [users, setUsers] = useState<AdminUser[]>([]);

  // Audit logs state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditUserId, setAuditUserId] = useState('');
  const [auditAction, setAuditAction] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [auditRows, setAuditRows] = useState<AdminAuditLogRecord[]>([]);
  const [auditMeta, setAuditMeta] = useState({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  });
  const [auditLoading, setAuditLoading] = useState(true);

  // Notesheet history state
  const [historySearch, setHistorySearch] = useState('');
  const [historyOutward, setHistoryOutward] = useState('');
  const [historyUserId, setHistoryUserId] = useState('');
  const [historyAction, setHistoryAction] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyRows, setHistoryRows] = useState<AdminNotesheetHistoryRecord[]>(
    [],
  );
  const [historyMeta, setHistoryMeta] = useState({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  });
  const [historyLoading, setHistoryLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .listUsers({ limit: 100 })
      .then((res) => setUsers(res.data))
      .catch(() => {});
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    setError(null);
    try {
      const res = await adminApi.listAuditLogs({
        search: auditSearch.trim() || undefined,
        userId: auditUserId ? Number(auditUserId) : undefined,
        action: auditAction || undefined,
        page: auditPage,
        limit: 25,
      });
      setAuditRows(res.data);
      setAuditMeta(res.meta);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load audit logs',
      );
    } finally {
      setAuditLoading(false);
    }
  }, [auditAction, auditPage, auditSearch, auditUserId]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setError(null);
    try {
      const res = await adminApi.listNotesheetHistory({
        search: historySearch.trim() || undefined,
        outwardNumber: historyOutward.trim() || undefined,
        userId: historyUserId ? Number(historyUserId) : undefined,
        action: historyAction || undefined,
        page: historyPage,
        limit: 25,
      });
      setHistoryRows(res.data);
      setHistoryMeta(res.meta);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load notesheet history',
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [
    historyAction,
    historyOutward,
    historyPage,
    historySearch,
    historyUserId,
  ]);

  useEffect(() => {
    if (activeTab === 'audit') {
      void loadAuditLogs();
    } else {
      void loadHistory();
    }
  }, [activeTab, loadAuditLogs, loadHistory]);

  const auditColumns = useMemo<Array<DataGridColumn<AdminAuditLogRecord>>>(
    () => [
      {
        key: 'createdAt',
        header: 'Timestamp',
        className: 'text-[11px] text-slate-600 tabular-nums',
        render: (row) => formatDateTime(row.createdAt),
      },
      {
        key: 'actor',
        header: 'Actor',
        render: (row) =>
          row.actorUser ? (
            <div>
              <span className="font-semibold text-slate-900">
                {row.actorUser.fullName}
              </span>
              <p className="text-[10.5px] text-slate-500">
                {row.actorUser.email}
                {row.actorUser.roleCode ? ` · ${row.actorUser.roleCode}` : ''}
              </p>
            </div>
          ) : (
            <span className="text-slate-400">System</span>
          ),
      },
      {
        key: 'action',
        header: 'Action',
        render: (row) => (
          <Badge
            tone={
              row.action === 'CREATE'
                ? 'emerald'
                : row.action === 'UPDATE'
                  ? 'amber'
                  : row.action === 'WORKFLOW_TRANSITION'
                    ? 'indigo'
                    : row.action === 'DELETE' || row.action === 'SOFT_DELETE'
                      ? 'rose'
                      : 'slate'
            }
            size="xs"
            rounded="md"
          >
            {row.action}
          </Badge>
        ),
      },
      {
        key: 'entity',
        header: 'Target Record',
        className: 'font-mono text-[11px] text-slate-700',
        render: (row) => `${row.entityName} #${row.entityId}`,
      },
      {
        key: 'changes',
        header: 'Field Changes / Details',
        className: 'max-w-[360px]',
        render: (row) => {
          const lines = summarizeAuditDiff(row);
          if (lines.length === 0) {
            return <span className="text-slate-400">—</span>;
          }
          return (
            <div className="space-y-0.5 text-[11px] text-slate-700 whitespace-normal">
              {lines.map((line, i) => (
                <div key={i} className="truncate font-mono" title={line}>
                  {line}
                </div>
              ))}
            </div>
          );
        },
      },
    ],
    [],
  );

  const historyColumns = useMemo<
    Array<DataGridColumn<AdminNotesheetHistoryRecord>>
  >(
    () => [
      {
        key: 'actedAt',
        header: 'Acted At',
        className: 'text-[11px] text-slate-600 tabular-nums',
        render: (row) => formatDateTime(row.actedAt),
      },
      {
        key: 'notesheet',
        header: 'Notesheet',
        className: 'max-w-[240px]',
        render: (row) => (
          <div className="min-w-0">
            <Link
              to={`/notesheets/${row.notesheetId}`}
              className="block font-mono text-[11.5px] font-semibold text-blue-700 hover:underline"
            >
              {row.notesheet?.outwardNumber ?? `Draft #${row.notesheetId}`}
            </Link>
            <p
              title={row.notesheet?.subject}
              className="truncate text-[11px] text-slate-600"
            >
              {row.notesheet?.subject ?? '—'}
            </p>
          </div>
        ),
      },
      {
        key: 'actor',
        header: 'Acted By',
        render: (row) =>
          row.actedByUser ? (
            <div>
              <span className="font-semibold text-slate-900">
                {row.actedByUser.fullName}
              </span>
              <p className="text-[10.5px] text-slate-500">
                {row.actedByUser.email}
              </p>
            </div>
          ) : (
            <span className="text-slate-500">User #{row.actedBy}</span>
          ),
      },
      {
        key: 'action',
        header: 'Action & Routing',
        render: (row) => {
          const meta = HISTORY_ACTION_LABELS[row.action] ?? {
            label: row.action,
            tone: 'slate' as const,
          };
          return (
            <div className="space-y-0.5">
              <Badge tone={meta.tone} size="xs" rounded="md">
                {meta.label}
              </Badge>
              {(row.fromRole || row.toRole) && (
                <p className="text-[10.5px] text-slate-500">
                  {row.fromRole ?? '—'} &rarr; {row.toRole ?? '—'}
                </p>
              )}
            </div>
          );
        },
      },
      {
        key: 'version',
        header: 'Ver.',
        align: 'center',
        render: (row) => (
          <Badge tone="indigo" size="xs" rounded="md">
            v{row.version}
          </Badge>
        ),
      },
      {
        key: 'changeSummary',
        header: 'Change Summary (Before -> After) & Remarks',
        className: 'max-w-[340px]',
        render: (row) => {
          const fields = row.changeSummary?.changedFields ?? [];
          if (fields.length === 0 && !row.remarks) {
            return <span className="text-slate-400">—</span>;
          }
          return (
            <div className="space-y-1 text-[11px] whitespace-normal">
              {fields.length > 0 && (
                <div className="space-y-0.5 rounded border border-amber-200 bg-amber-50/70 px-2 py-1 text-amber-950">
                  {fields.map((f, idx) => (
                    <div key={idx}>
                      <span className="font-semibold">{f.label}:</span>{' '}
                      <span>{String(f.before ?? '—')}</span> &rarr;{' '}
                      <span className="font-semibold">
                        {String(f.after ?? '—')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {row.remarks && (
                <p className="text-slate-700">{row.remarks}</p>
              )}
            </div>
          );
        },
      },
    ],
    [],
  );

  return (
    <div className="space-y-3">
      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              activeTab === 'audit'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            Audit Logs ({auditMeta.total})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              activeTab === 'history'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Notesheet History ({historyMeta.total})
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            void (activeTab === 'audit' ? loadAuditLogs() : loadHistory())
          }
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {activeTab === 'audit' ? (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => {
                  setAuditSearch(e.target.value);
                  setAuditPage(1);
                }}
                placeholder="Search entity, record ID, actor name/email..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-2.5 pl-8 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <select
              value={auditUserId}
              onChange={(e) => {
                setAuditUserId(e.target.value);
                setAuditPage(1);
              }}
              className="max-w-[200px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Users</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>

            <select
              value={auditAction}
              onChange={(e) => {
                setAuditAction(e.target.value);
                setAuditPage(1);
              }}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Actions</option>
              {AUDIT_ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <DataGrid
            compact
            nowrapCells={false}
            columns={auditColumns}
            data={auditRows}
            rowKey={(row) => row.id}
            loading={auditLoading}
            emptyTitle="No audit logs found"
            emptyDescription="Audit events appear here when users sign in or mutate records."
            pagination={{
              page: auditMeta.page,
              pageSize: auditMeta.limit,
              totalPages: auditMeta.totalPages,
              total: auditMeta.total,
              onPageChange: setAuditPage,
            }}
          />
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => {
                  setHistorySearch(e.target.value);
                  setHistoryPage(1);
                }}
                placeholder="Search subject, remarks, actor name/email..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-2.5 pl-8 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="relative w-full sm:w-48">
              <FileText className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={historyOutward}
                onChange={(e) => {
                  setHistoryOutward(e.target.value);
                  setHistoryPage(1);
                }}
                placeholder="Outward No..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-2.5 pl-8 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <select
              value={historyUserId}
              onChange={(e) => {
                setHistoryUserId(e.target.value);
                setHistoryPage(1);
              }}
              className="max-w-[200px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Actors</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>

            <select
              value={historyAction}
              onChange={(e) => {
                setHistoryAction(e.target.value);
                setHistoryPage(1);
              }}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Workflow Actions</option>
              {Object.entries(HISTORY_ACTION_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <DataGrid
            compact
            nowrapCells={false}
            columns={historyColumns}
            data={historyRows}
            rowKey={(row) => row.id}
            loading={historyLoading}
            emptyTitle="No notesheet history records"
            emptyDescription="Notesheet workflow transitions and revision diffs will appear here."
            pagination={{
              page: historyMeta.page,
              pageSize: historyMeta.limit,
              totalPages: historyMeta.totalPages,
              total: historyMeta.total,
              onPageChange: setHistoryPage,
            }}
          />
        </>
      )}
    </div>
  );
}
