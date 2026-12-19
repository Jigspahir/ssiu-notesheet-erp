import {
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  Globe2,
  GraduationCap,
  History,
  PauseCircle,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { PortalHeaderBanner } from '../../../shared/components';
import type { SuperAdminTenantItem } from '../../../types/notesheet.types';
import { adminApi, type AdminOverviewResult } from '../api/admin.api';
import { AdminDepartmentsSettingsPanel } from '../components/AdminDepartmentsSettingsPanel';
import { AdminLogsPanel } from '../components/AdminLogsPanel';
import { AdminReportsPanel } from '../components/AdminReportsPanel';
import { AdminStudentsPanel } from '../components/AdminStudentsPanel';
import { AdminTenantsPanel } from '../components/AdminTenantsPanel';
import { AdminTicketsPanel } from '../components/AdminTicketsPanel';
import { AdminUsersPanel } from '../components/AdminUsersPanel';
import { SuperAdminSecurityLogsPanel } from '../components/SuperAdminSecurityLogsPanel';

type AdminDashboardTab =
  | 'users'
  | 'students'
  | 'tickets'
  | 'logs'
  | 'reports'
  | 'settings'
  | 'tenants'
  | 'security-logs';

interface AdminDashboardPageProps {
  initialTab?: AdminDashboardTab;
}

export function AdminDashboardPage({ initialTab }: AdminDashboardPageProps) {
  const { user } = useAuth();
  const isPlatformSuperAdmin = user?.role === 'SUPER_ADMIN';
  const [activeTab, setActiveTab] = useState<AdminDashboardTab>(() => {
    if (initialTab === 'tenants' && !isPlatformSuperAdmin) {
      return 'users';
    }
    if (initialTab) return initialTab;
    return isPlatformSuperAdmin ? 'tenants' : 'users';
  });
  const [overview, setOverview] = useState<AdminOverviewResult | null>(null);
  const [tenants, setTenants] = useState<SuperAdminTenantItem[]>([]);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [coldStartHint, setColdStartHint] = useState<string | null>(null);
  const [tenantsLoadError, setTenantsLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (
      (initialTab === 'tenants' || initialTab === 'security-logs') &&
      isPlatformSuperAdmin
    ) {
      setActiveTab(initialTab);
    } else if (
      initialTab &&
      initialTab !== 'tenants' &&
      initialTab !== 'security-logs'
    ) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isPlatformSuperAdmin]);

  const loadOverview = useCallback(
    async (opts?: { silent?: boolean }) => {
      const silent = Boolean(opts?.silent);
      if (!silent) {
        setLoadingOverview(true);
        setColdStartHint(null);
        setTenantsLoadError(null);
      }
      try {
        if (isPlatformSuperAdmin) {
          const list = await adminApi.listTenants({
            retries: 2,
            slowThresholdMs: 8000,
            onSlowRequest: () =>
              !silent && setColdStartHint('Waking up backend server...'),
            onRetrying: (attempt, max) =>
              !silent &&
              setColdStartHint(
                `Waking up backend server... (retrying ${attempt}/${max})`,
              ),
          });
          setTenants(list);
        } else {
          const data = await adminApi.getOverview();
          setOverview(data);
        }
      } catch (err) {
        if (isPlatformSuperAdmin && !silent) {
          setTenantsLoadError(
            err instanceof Error
              ? err.message
              : 'Unable to load university tenants',
          );
        }
      } finally {
        if (!silent) {
          setLoadingOverview(false);
          setColdStartHint(null);
        }
      }
    },
    [isPlatformSuperAdmin],
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  if (isPlatformSuperAdmin) {
    const activeTenantsCount = tenants.filter((t) => t.isActive).length;
    const suspendedTenantsCount = tenants.length - activeTenantsCount;
    const totalTenantUsers = tenants.reduce(
      (sum, t) => sum + (t.stats?.usersCount ?? 0),
      0,
    );
    const totalTenantNotesheets = tenants.reduce(
      (sum, t) => sum + (t.stats?.notesheetsCount ?? 0),
      0,
    );
    const renewalsAttentionCount = tenants.filter(
      (t) =>
        t.isExpiringSoon ||
        t.isExpired ||
        t.paymentStatus === 'DUE' ||
        t.paymentStatus === 'OVERDUE',
    ).length;

    const saasKpis = [
      {
        id: 'total-tenants',
        label: 'Total Universities',
        value: loadingOverview ? '—' : String(tenants.length),
        sub: 'Onboarded SaaS workspaces',
        icon: Globe2,
        accent: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700',
      },
      {
        id: 'active-tenants',
        label: 'Active Portals',
        value: loadingOverview ? '—' : String(activeTenantsCount),
        sub: 'Live university subdomains',
        icon: CheckCircle2,
        accent: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      },
      {
        id: 'suspended-tenants',
        label: 'Suspended Portals',
        value: loadingOverview ? '—' : String(suspendedTenantsCount),
        sub: 'Paused university workspaces',
        icon: PauseCircle,
        accent: 'border-amber-200 bg-amber-50 text-amber-700',
      },
      {
        id: 'tenant-users',
        label: 'Total Tenant Users',
        value: loadingOverview ? '—' : String(totalTenantUsers),
        sub: 'Accounts across all portals',
        icon: Users,
        accent: 'border-blue-200 bg-blue-50 text-blue-700',
      },
      {
        id: 'tenant-notesheets',
        label: 'Total Notesheets',
        value: loadingOverview ? '—' : String(totalTenantNotesheets),
        sub: 'Tracked across all universities',
        icon: History,
        accent: 'border-cyan-200 bg-cyan-50 text-cyan-700',
      },
      {
        id: 'renewal-alerts',
        label: 'Renewals / Due',
        value: loadingOverview ? '—' : String(renewalsAttentionCount),
        sub: 'Expiring <=30d or payment due',
        icon: CalendarClock,
        accent:
          renewalsAttentionCount > 0
            ? 'border-rose-200 bg-rose-50 text-rose-700'
            : 'border-emerald-200 bg-emerald-50 text-emerald-700',
      },
    ];

    return (
      <div className="space-y-3.5">
        <PortalHeaderBanner
          badgeLabel="SUPER_ADMIN"
          badgeIcon={<ShieldCheck className="mr-1 inline h-3 w-3" />}
          actions={
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="inline-flex items-center gap-1.5 rounded-md border border-fuchsia-200 bg-white px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-700 transition hover:border-fuchsia-300 hover:bg-fuchsia-50/50"
            >
              <RefreshCw className="h-3.5 w-3.5 text-fuchsia-600" />
              Refresh SaaS Metrics
            </button>
          }
        />

        <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {saasKpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left shadow-2xs"
              >
                <div className="min-w-0">
                  <span className="block text-[10.5px] leading-tight font-semibold tracking-wide text-slate-500 uppercase">
                    {kpi.label}
                  </span>
                  <p className="mt-0.5 text-xl font-extrabold text-slate-900 tabular-nums">
                    {kpi.value}
                  </p>
                  <span className="block text-[11px] leading-tight text-slate-500">
                    {kpi.sub}
                  </span>
                </div>
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${kpi.accent}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>
              </div>
            );
          })}
        </section>

        <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab('tenants')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
                activeTab !== 'security-logs'
                  ? 'bg-fuchsia-700 text-white shadow-2xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Globe2 className="h-3.5 w-3.5" />
              Universities (SaaS)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('security-logs')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
                activeTab === 'security-logs'
                  ? 'bg-fuchsia-700 text-white shadow-2xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Password &amp; Security Logs
            </button>
          </div>

          {activeTab === 'security-logs' ? (
            <SuperAdminSecurityLogsPanel tenants={tenants} />
          ) : (
            <AdminTenantsPanel
              managedByOverview
              initialTenants={tenants}
              initialLoading={loadingOverview}
              initialColdStartHint={coldStartHint}
              initialError={tenantsLoadError}
              onTenantUpdated={(updated) =>
                setTenants((prev) =>
                  prev.map((item) => (item.id === updated.id ? updated : item)),
                )
              }
              onMutated={() => void loadOverview({ silent: true })}
            />
          )}
        </section>
      </div>
    );
  }

  const counts = overview?.systemInfo.counts;

  const staffActive = counts?.staffActive ?? counts?.activeUsers ?? 0;
  const staffTotal = counts?.staffTotal ?? counts?.totalUsers ?? 0;
  const studentsActive = counts?.studentsActive ?? counts?.activeStudents ?? 0;
  const studentsTotal = counts?.studentsTotal ?? counts?.totalStudents ?? 0;

  const kpis = [
    {
      id: 'users' as const,
      label: 'ERP Users & Staff',
      value: counts ? `${staffActive}/${staffTotal}` : '—',
      sub: 'Active / Total ERP staff',
      icon: Users,
      accent: 'border-blue-200 bg-blue-50 text-blue-600',
      tab: 'users' as const,
    },
    {
      id: 'students' as const,
      label: 'Students',
      value: counts ? `${studentsActive}/${studentsTotal}` : '—',
      sub: 'Active / Total Students',
      icon: GraduationCap,
      accent: 'border-sky-200 bg-sky-50 text-sky-600',
      tab: 'students' as const,
    },
    {
      id: 'departments' as const,
      label: 'Organization Units',
      value: counts ? String(counts.totalDepartments) : '—',
      sub: 'Institutes, Depts & Offices',
      icon: Building2,
      accent: 'border-indigo-200 bg-indigo-50 text-indigo-600',
      tab: 'settings' as const,
    },
    {
      id: 'audit' as const,
      label: 'Audit Log Events',
      value: counts ? String(counts.totalAuditLogs) : '—',
      sub: 'Security & audit events',
      icon: ScrollText,
      accent: 'border-emerald-200 bg-emerald-50 text-emerald-600',
      tab: 'logs' as const,
    },
    {
      id: 'history' as const,
      label: 'Notesheet History',
      value: counts ? String(counts.totalHistoryEvents) : '—',
      sub: `${counts?.totalNotesheets ?? 0} notesheets tracked`,
      icon: History,
      accent: 'border-amber-200 bg-amber-50 text-amber-600',
      tab: 'logs' as const,
    },
  ];

  return (
    <div className="space-y-3.5">
      {/* Unified Admin Header Banner */}
      <PortalHeaderBanner
        badgeLabel={isPlatformSuperAdmin ? 'SUPER_ADMIN' : 'ADMIN'}
        badgeIcon={<ShieldCheck className="mr-1 inline h-3 w-3" />}
        actions={
          <>
            <Link
              to="/admin/users"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-50"
            >
              <Users className="h-3.5 w-3.5 text-blue-600" />
              Users &amp; Roles
            </Link>
            <Link
              to="/admin/logs"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-50"
            >
              <ScrollText className="h-3.5 w-3.5 text-emerald-600" />
              Audit &amp; History
            </Link>
            <Link
              to="/admin/reports"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-50"
            >
              <BarChart3 className="h-3.5 w-3.5 text-indigo-600" />
              Reports
            </Link>
            <Link
              to="/admin/settings"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-3.5 w-3.5 text-slate-600" />
              Settings
            </Link>
          </>
        }
      />

      {/* Condensed 5-Card Admin KPI Row */}
      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.id}
              type="button"
              onClick={() => setActiveTab(kpi.tab)}
              className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left shadow-2xs transition hover:border-blue-300"
            >
              <div className="min-w-0">
                <span className="block text-[10.5px] leading-tight font-semibold tracking-wide text-slate-500 uppercase">
                  {kpi.label}
                </span>
                <p className="mt-0.5 text-xl font-extrabold text-slate-900 tabular-nums">
                  {loadingOverview ? '—' : kpi.value}
                </p>
                <span className="block text-[11px] leading-tight text-slate-500">
                  {kpi.sub}
                </span>
              </div>
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${kpi.accent}`}
              >
                <Icon className="h-3.5 w-3.5" />
              </div>
            </button>
          );
        })}
      </section>

      {/* Tabbed Admin Workspace */}
      <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              activeTab === 'users'
                ? 'bg-orange-600 text-white shadow-2xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            User &amp; Role Management
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('students')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              activeTab === 'students'
                ? 'bg-orange-600 text-white shadow-2xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" />
            Students
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tickets')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              activeTab === 'tickets'
                ? 'bg-orange-600 text-white shadow-2xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Ticket className="h-3.5 w-3.5" />
            Support / Change Tickets
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              activeTab === 'logs'
                ? 'bg-orange-600 text-white shadow-2xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ScrollText className="h-3.5 w-3.5" />
            Audit Logs &amp; Notesheet History
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              activeTab === 'reports'
                ? 'bg-orange-600 text-white shadow-2xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Reports
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              activeTab === 'settings'
                ? 'bg-orange-600 text-white shadow-2xs'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            Organization &amp; System Settings
          </button>
          {isPlatformSuperAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('tenants')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
                activeTab === 'tenants'
                  ? 'bg-orange-600 text-white shadow-2xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Globe2 className="h-3.5 w-3.5" />
              Universities (SaaS)
            </button>
          )}
        </div>

        {activeTab === 'users' && (
          <AdminUsersPanel
            managedByOverview
            initialOverview={overview}
            initialLoading={loadingOverview}
            onMutated={() => void loadOverview()}
          />
        )}
        {activeTab === 'students' && (
          <AdminStudentsPanel onMutated={() => void loadOverview()} />
        )}
        {activeTab === 'tickets' && <AdminTicketsPanel />}
        {activeTab === 'logs' && <AdminLogsPanel />}
        {activeTab === 'reports' && <AdminReportsPanel />}
        {activeTab === 'settings' && (
          <AdminDepartmentsSettingsPanel
            managedByOverview
            initialOverview={overview}
            initialLoading={loadingOverview}
            onMutated={() => void loadOverview()}
          />
        )}
        {activeTab === 'tenants' && isPlatformSuperAdmin && <AdminTenantsPanel />}
      </section>
    </div>
  );
}
