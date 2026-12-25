import { LogOut, Menu, ShieldCheck, UserCircle2 } from 'lucide-react';
import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ROLE_LABELS } from '../../constants/notesheet.constants';
import { useAuth } from '../../context/AuthContext';
import {
  formatDepartmentLabel,
  formatUniversityLabel,
  normalizeAcademicCasing,
} from '../../utils/formatters';
import {
  NotificationBell,
  NotificationsProvider,
  NotificationToastHost,
} from '../../features/notifications/NotificationCenter';
import { Badge } from './Badge';
import { Sidebar } from './Sidebar';

const SIDEBAR_STORAGE_KEY = 'erp_sidebar_collapsed';

export function AppLayout() {
  const { user, scope, logout } = useAuth();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState<boolean>(
    () => localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true',
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      return next;
    });
  };

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const universityLabel = user
    ? isSuperAdmin
      ? 'Jay Murlidhar Group'
      : user.universityCode || formatUniversityLabel(user)
    : '';
  const scopeLabel = user
    ? isSuperAdmin
      ? 'Platform SaaS (All Universities)'
      : scope?.isUniversityWide
        ? 'All Departments'
        : formatDepartmentLabel(user)
    : '';

  const isStudent = user?.role === 'STUDENT';
  const profilePath = isStudent ? '/student/profile' : '/profile';

  const isFacultyAcademicRoute = pathname.startsWith('/faculty/academic');
  const facultyAcademicShortRole =
    user?.role === 'FACULTY'
      ? 'Faculty'
      : user?.role === 'HOD'
        ? 'HOD'
        : user?.role === 'HOI'
          ? 'HOI'
          : user
            ? ROLE_LABELS[user.role]
            : '';
  const facultyAcademicUnit =
    user?.departmentCode?.trim() ||
    user?.instituteCode?.trim() ||
    scopeLabel;

  const topModuleTitle = pathname.startsWith('/admin/academic')
    ? 'Academic Setup'
    : pathname === '/faculty/academic/materials'
      ? 'Materials & Assignments'
      : pathname === '/faculty/academic/report'
        ? 'Attendance Report'
        : pathname === '/faculty/academic/approvals'
          ? 'Extra Lecture Approvals'
          : isFacultyAcademicRoute
            ? 'Mark Attendance'
            : pathname.startsWith('/student/academic')
              ? 'Academic'
              : isStudent
                ? 'Student Portal'
                : user?.role === 'SUPER_ADMIN'
                  ? 'Platform SaaS Administration'
                  : user?.role === 'ADMIN'
                    ? 'ERP System Administration'
                    : 'Official Notesheet Module';

  const layoutBody = (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 print:bg-white">
      <Sidebar
        user={user}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {Boolean(user?.impersonatedBy) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-fuchsia-200 bg-fuchsia-50/90 px-4 py-1.5 text-[11px] text-fuchsia-950 sm:px-6 print:hidden">
            <div className="flex min-w-0 items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-fuchsia-700" />
              <span className="font-bold text-fuchsia-900">
                Super Admin Session
              </span>
              <span className="hidden text-fuchsia-700 sm:inline">&middot;</span>
              <span className="truncate text-fuchsia-800">
                Scoped University Admin access as <strong>{user?.email}</strong>
                {user?.impersonatedByEmail
                  ? ` (launched by ${user.impersonatedByEmail})`
                  : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={logout}
              className="rounded border border-fuchsia-300 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-fuchsia-900 hover:bg-fuchsia-100"
            >
              End Session
            </button>
          </div>
        )}
        <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white print:hidden">
          <div className="flex h-11 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
              >
                <Menu className="h-3.5 w-3.5" />
              </button>

              <div className="min-w-0 leading-tight">
                <p className="truncate text-[12.5px] font-semibold text-slate-900">
                  {topModuleTitle}
                </p>
                {user && (
                  <p className="truncate text-[11px] text-slate-500">
                    {isFacultyAcademicRoute
                      ? `${facultyAcademicUnit} · ${facultyAcademicShortRole}`
                      : normalizeAcademicCasing(`${universityLabel} · ${scopeLabel}`)}
                  </p>
                )}
              </div>
            </div>

            {user && (
              <div className="flex items-center gap-2.5">
                {!isStudent && !isSuperAdmin && <NotificationBell />}

                <div className="hidden md:block">
                  <Badge
                    tone={isSuperAdmin ? 'purple' : 'indigo'}
                    size="xs"
                    rounded="md"
                    className={
                      isSuperAdmin
                        ? 'bg-fuchsia-50/90 py-1 text-fuchsia-800 ring-fuchsia-200/90'
                        : 'bg-indigo-50/70 py-1 ring-indigo-200/80'
                    }
                  >
                    <ShieldCheck className="h-3 w-3" />
                    {ROLE_LABELS[user.role]}
                  </Badge>
                </div>

                <Link
                  to={profilePath}
                  title="My Profile"
                  className="hidden items-center gap-2 border-r border-slate-200/90 pr-2.5 text-right leading-tight transition hover:opacity-80 sm:flex"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      {user.fullName}
                    </p>
                    <p className="text-[10.5px] text-slate-500">{user.email}</p>
                  </div>
                  <UserCircle2 className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>

                <Link
                  to={profilePath}
                  title="My Profile"
                  aria-label="My Profile"
                  className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-50 sm:hidden"
                >
                  <UserCircle2 className="h-3.5 w-3.5" />
                </Link>

                <button
                  type="button"
                  onClick={logout}
                  title="Sign out"
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-4 sm:px-6 print:p-0">
          <div className="mx-auto max-w-6xl print:max-w-none">
            <Outlet />
          </div>
        </main>
      </div>
      {!isStudent && <NotificationToastHost />}
    </div>
  );

  if (isStudent) {
    return layoutBody;
  }

  return <NotificationsProvider>{layoutBody}</NotificationsProvider>;
}
