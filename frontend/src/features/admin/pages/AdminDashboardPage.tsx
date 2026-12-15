import {
  BarChart3,
  Building2,
  Globe2,
  GraduationCap,
  History,
  ScrollText,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { PortalHeaderBanner } from '../../../shared/components';
import { adminApi, type AdminOverviewResult } from '../api/admin.api';
import { AdminDepartmentsSettingsPanel } from '../components/AdminDepartmentsSettingsPanel';
import { AdminLogsPanel } from '../components/AdminLogsPanel';
import { AdminReportsPanel } from '../components/AdminReportsPanel';
import { AdminStudentsPanel } from '../components/AdminStudentsPanel';
import { AdminTenantsPanel } from '../components/AdminTenantsPanel';
import { AdminTicketsPanel } from '../components/AdminTicketsPanel';
import { AdminUsersPanel } from '../components/AdminUsersPanel';

type AdminDashboardTab =
  | 'users'
  | 'students'
  | 'tickets'
  | 'logs'
  | 'reports'
  | 'settings'
  | 'tenants';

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
  const [loadingOverview, setLoadingOverview] = useState(true);

  useEffect(() => {
    if (initialTab === 'tenants' && isPlatformSuperAdmin) {
      setActiveTab('tenants');
    } else if (initialTab && initialTab !== 'tenants') {
      setActiveTab(initialTab);
    }
  }, [initialTab, isPlatformSuperAdmin]);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const data = await adminApi.getOverview();
      setOverview(data);
    } catch {
      // Panels below surface detailed errors if API fails
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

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
