import {
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '../../../shared/components';
import type {
  SuperAdminSecurityLogItem,
  SuperAdminTenantItem,
} from '../../../types/notesheet.types';
import { formatDateTime } from '../../../utils/formatters';
import { adminApi } from '../api/admin.api';

interface SuperAdminSecurityLogsPanelProps {
  tenants?: SuperAdminTenantItem[];
}

const ACTION_BADGE_META: Record<
  string,
  {
    label: string;
    tone: 'blue' | 'emerald' | 'amber' | 'purple' | 'rose' | 'indigo' | 'slate';
  }
> = {
  USER_CREATED: { label: 'User Created', tone: 'blue' },
  BULK_USER_CREATED: { label: 'Bulk User Created', tone: 'indigo' },
  SELF_CHANGE: { label: 'Self PW Change', tone: 'emerald' },
  ADMIN_RESET: { label: 'Admin PW Reset', tone: 'amber' },
  SUPER_ADMIN_RESET: { label: 'Super Admin PW Reset', tone: 'purple' },
  IMPERSONATION: { label: 'Impersonation', tone: 'rose' },
  POLICY_CHANGE: { label: 'PW Policy Update', tone: 'slate' },
  TENANT_STATUS_CHANGE: { label: 'Portal Status', tone: 'amber' },
};

export function SuperAdminSecurityLogsPanel({
  tenants = [],
}: SuperAdminSecurityLogsPanelProps) {
  const [logs, setLogs] = useState<SuperAdminSecurityLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [universityFilter, setUniversityFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 25, totalPages: 1 });

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listSecurityLogs({
        universityId: universityFilter ? Number(universityFilter) : undefined,
        actionType: actionFilter || undefined,
        search: search.trim() || undefined,
        page,
        limit: 25,
      });
      setLogs(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load password & security logs',
      );
    } finally {
      setLoading(false);
    }
  }, [universityFilter, actionFilter, search, page]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <ShieldAlert className="h-4 w-4 text-fuchsia-600" />
            Password &amp; Security Audit Trail
          </h2>
          <p className="text-[11.5px] text-slate-500">
            Track user credential creation, self-service password changes, admin resets, policy updates, and Super Admin impersonation sessions across all universities.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadLogs()}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5 text-fuchsia-600" />
          Refresh
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
        <div className="relative min-w-[210px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search target user, email, actor, or university..."
            className="h-8 w-full rounded-md border border-slate-300 bg-white py-1 pr-2.5 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by university"
          value={universityFilter}
          onChange={(e) => {
            setUniversityFilter(e.target.value);
            setPage(1);
          }}
          className="h-8 min-w-[165px] rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-violet-500 focus:outline-none"
        >
          <option value="">All Universities</option>
          {tenants.map((t) => (
            <option key={t.id} value={t.id}>
              {t.code} — {t.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by event type"
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          className="h-8 min-w-[165px] rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-violet-500 focus:outline-none"
        >
          <option value="">All Security Events</option>
          <option value="USER_CREATED">User &amp; Password Created</option>
          <option value="BULK_USER_CREATED">Bulk User Creation</option>
          <option value="SELF_CHANGE">Self Password Change</option>
          <option value="ADMIN_RESET">University Admin Reset</option>
          <option value="SUPER_ADMIN_RESET">Super Admin Reset</option>
          <option value="IMPERSONATION">Super Admin Impersonation</option>
          <option value="POLICY_CHANGE">Password Policy Update</option>
          <option value="TENANT_STATUS_CHANGE">Portal Status (Suspend/Activate)</option>
        </select>
      </div>

      {error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-slate-200 bg-white py-12 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-fuchsia-600" />
          Loading security audit trail...
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50/40 py-10 text-center text-xs text-slate-500">
          No password or security audit events match the active filters.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[10.5px] font-bold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2">Timestamp</th>
                <th className="px-3 py-2">University</th>
                <th className="px-3 py-2">Action Type</th>
                <th className="px-3 py-2">Target User</th>
                <th className="px-3 py-2">Changed By</th>
                <th className="px-3 py-2">Summary &amp; IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((row) => {
                const badgeMeta = ACTION_BADGE_META[row.actionType] ?? {
                  label: row.actionType,
                  tone: 'slate' as const,
                };
                return (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 whitespace-nowrap text-[11px] text-slate-600 tabular-nums">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td className="px-3 py-2">
                      {row.universityCode ? (
                        <div>
                          <span className="font-mono text-[11px] font-bold text-slate-800">
                            {row.universityCode}
                          </span>
                          <p className="max-w-[150px] truncate text-[10.5px] text-slate-500">
                            {row.universityName}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Platform
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Badge tone={badgeMeta.tone} size="xs" rounded="md">
                        {row.actionType === 'IMPERSONATION' ? (
                          <ShieldCheck className="mr-1 inline h-3 w-3" />
                        ) : (
                          <KeyRound className="mr-1 inline h-3 w-3" />
                        )}
                        {badgeMeta.label}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-900">
                        {row.targetUserName || '—'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {row.targetUserEmail || '—'}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="font-medium text-slate-800">
                          {row.changedByName || row.changedByEmail || 'System'}
                        </span>
                        {row.changedByRole && (
                          <Badge tone="slate" size="xs" rounded="md">
                            {row.changedByRole}
                          </Badge>
                        )}
                        {row.impersonatedBy &&
                          row.actionType !== 'IMPERSONATION' && (
                            <Badge tone="rose" size="xs" rounded="md">
                              via Impersonation
                            </Badge>
                          )}
                      </div>
                      {row.changedByEmail && row.changedByName && (
                        <div className="text-[10.5px] text-slate-500">
                          {row.changedByEmail}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-slate-700">
                      <p>{row.summary}</p>
                      {row.ipAddress && (
                        <p className="font-mono text-[10px] text-slate-400">
                          IP: {row.ipAddress}
                        </p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>
            Showing page {meta.page} of {meta.totalPages} ({meta.total} events)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              className="rounded border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
