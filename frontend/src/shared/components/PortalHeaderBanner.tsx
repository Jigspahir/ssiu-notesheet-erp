import { useMemo, type ReactNode } from 'react';
import { ROLE_LABELS } from '../../constants/notesheet.constants';
import { useAuth } from '../../context/AuthContext';
import type { RoleCode } from '../../types/notesheet.types';
import {
  formatDepartmentLabel,
  formatUniversityLabel,
  normalizeAcademicCasing,
} from '../../utils/formatters';
import { Badge } from './Badge';

export const PORTAL_TITLES: Record<RoleCode, string> = {
  FACULTY: 'Faculty & Staff Portal',
  HOD: 'Head of Department Portal',
  HOI: 'Head of Institute Portal',
  RO_OFFICE: 'Registrar Office Portal',
  VICE_PRESIDENT: 'Executive Sanction Portal',
  PRESIDENT: 'President Executive Portal',
  ACADEMIC_HEAD: 'Academic Head Portal',
  ACCOUNTS: 'Accounts & Disbursement Portal',
  ADMIN: 'ERP System Administrator Console',
  SUPER_ADMIN: 'Jay Murlidhar Group — Platform SaaS Console',
  STUDENT: 'Student Academic Portal',
};

export const PORTAL_SUBTITLES: Record<RoleCode, string> = {
  FACULTY:
    'Draft proposals, submit official notesheets, and track approvals across your department.',
  HOD: 'Review departmental submissions, endorse proposals to HOI, and manage department drafts.',
  HOI: 'Evaluate institute notesheets endorsed by HODs and route verified requests to the Registrar Office.',
  RO_OFFICE:
    'Assign official R.O Inward numbers, audit university-wide submissions, and oversee post-sanction follow-ups.',
  VICE_PRESIDENT:
    'Review R.O-verified proposals across all departments and grant final executive sanction.',
  PRESIDENT:
    'Oversee university-wide governance, strategic proposals, and executive sanctions.',
  ACADEMIC_HEAD:
    'Supervise academic institutes and departments, track notesheets, and review academic activity.',
  ACCOUNTS:
    'Verify sanctioned financial notesheets, review payment purposes, and record payment disbursement.',
  ADMIN:
    'Manage users, roles, organizational units, system configuration, and live audit trails.',
  SUPER_ADMIN:
    'Onboard university workspaces, manage subdomain portals, and oversee Jay Murlidhar Group SaaS tenants.',
  STUDENT:
    'View your academic enrollment details, institutional assignment, and assigned faculty mentor.',
};

export interface PortalHeaderBannerProps {
  title?: string;
  subtitle?: string;
  scopeLabel?: string;
  designation?: string | null;
  badgeLabel?: string;
  badgeIcon?: ReactNode;
  extraBadges?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
}

export function PortalHeaderBanner({
  title,
  subtitle,
  scopeLabel,
  designation,
  badgeLabel,
  badgeIcon,
  extraBadges,
  icon,
  actions,
}: PortalHeaderBannerProps) {
  const { user, scope } = useAuth();
  const role: RoleCode = user?.role ?? 'FACULTY';

  const resolvedScopeLabel = useMemo(() => {
    if (scopeLabel !== undefined) return scopeLabel;
    if (!user) return '';
    if (user.role === 'SUPER_ADMIN') {
      return 'Jay Murlidhar Group · Platform SaaS (All Universities)';
    }
    const univ = user.universityCode || formatUniversityLabel(user);
    const dept = scope?.isUniversityWide
      ? 'All Departments'
      : user.accessScope === 'ALL_ACADEMIC'
        ? 'All Academic Institutes & Departments'
        : formatDepartmentLabel(user);
    return normalizeAcademicCasing(`${univ} · ${dept}`);
  }, [scope?.isUniversityWide, scopeLabel, user]);

  const resolvedTitle = title ?? PORTAL_TITLES[role];
  const resolvedBadge = badgeLabel ?? ROLE_LABELS[role];
  const resolvedSubtitle = subtitle ?? PORTAL_SUBTITLES[role];
  const rawDesignation = designation ?? user?.designation;
  const normalizedDesignation = rawDesignation
    ? normalizeAcademicCasing(
        rawDesignation.replace(/\bUnivesity\b/g, 'University'),
      ).trim()
    : '';
  const showDesignation =
    Boolean(normalizedDesignation) &&
    normalizedDesignation.toLowerCase() !== resolvedBadge.toLowerCase() &&
    normalizedDesignation.toLowerCase() !== resolvedTitle.toLowerCase();

  const isPlatformSuperAdmin = role === 'SUPER_ADMIN';

  return (
    <section
      className={`flex flex-col gap-2.5 rounded-lg border bg-white px-4 py-3 shadow-2xs lg:flex-row lg:items-center lg:justify-between lg:gap-4 ${
        isPlatformSuperAdmin
          ? 'border-slate-200 border-l-4 border-l-fuchsia-600'
          : 'border-slate-200'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {icon && (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
              isPlatformSuperAdmin
                ? 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700'
                : 'border-blue-200 bg-blue-50 text-blue-700'
            }`}
          >
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base font-bold text-slate-900 sm:text-lg">
              {resolvedTitle}
            </h1>
            <Badge
              tone={isPlatformSuperAdmin ? 'purple' : 'indigo'}
              size="xs"
              rounded="md"
              className={
                isPlatformSuperAdmin
                  ? 'bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-200'
                  : undefined
              }
            >
              {badgeIcon}
              {resolvedBadge}
            </Badge>
            {extraBadges}
          </div>
          {resolvedSubtitle && (
            <p className="mt-0.5 text-xs leading-snug text-slate-600">
              {resolvedSubtitle}
            </p>
          )}
          {(resolvedScopeLabel || showDesignation) && (
            <p className="mt-0.5 truncate text-[11px] leading-snug font-medium text-slate-500">
              {showDesignation ? `Designation: ${normalizedDesignation}` : ''}
              {showDesignation && resolvedScopeLabel ? ' · ' : ''}
              {resolvedScopeLabel ? `Scope: ${resolvedScopeLabel}` : ''}
            </p>
          )}
        </div>
      </div>

      {actions && (
        <div className="flex w-full shrink-0 flex-col gap-2 md:w-auto md:flex-row md:flex-wrap lg:flex-nowrap [&>*]:w-full [&>*]:justify-center md:[&>*]:w-auto">
          {actions}
        </div>
      )}
    </section>
  );
}
