import {
  BarChart3,
  FilePenLine,
  Globe2,
  GraduationCap,
  LayoutDashboard,
  ScrollText,
  Settings,
  ShieldCheck,
  Ticket,
  UserCircle2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { RoleCode } from '../types/notesheet.types';

export interface NavItem {
  id: string;
  label: string;
  to: string;
  end?: boolean;
  icon: LucideIcon;
  keywords?: readonly string[];
  allowedRoles?: readonly RoleCode[];
  excludedRoles?: readonly RoleCode[];
}

export interface NavSection {
  id: string;
  title?: string;
  items: readonly NavItem[];
}

export const ROLE_PORTAL_LABELS: Record<RoleCode, string> = {
  SUPER_ADMIN: 'PLATFORM SAAS PORTAL',
  ADMIN: 'ADMIN PORTAL',
  PRESIDENT: 'PRESIDENT PORTAL',
  FACULTY: 'FACULTY PORTAL',
  HOD: 'HOD PORTAL',
  HOI: 'HOI PORTAL',
  RO_OFFICE: 'R.O OFFICE PORTAL',
  VICE_PRESIDENT: 'VICE PRESIDENT PORTAL',
  ACADEMIC_HEAD: 'ACADEMIC HEAD PORTAL',
  ACCOUNTS: 'ACCOUNTS PORTAL',
  STUDENT: 'STUDENT PORTAL',
};

// Centralized sidebar configuration. Future ERP modules can append sections/items here.
export const SIDEBAR_SECTIONS: readonly NavSection[] = [
  {
    id: 'student-module',
    title: 'STUDENT PORTAL',
    items: [
      {
        id: 'student-dashboard',
        label: 'Dashboard',
        to: '/student/dashboard',
        end: true,
        icon: LayoutDashboard,
        keywords: ['dashboard', 'home', 'student', 'mentor'],
        allowedRoles: ['STUDENT'],
      },
      {
        id: 'student-profile',
        label: 'My Profile',
        to: '/student/profile',
        end: true,
        icon: UserCircle2,
        keywords: ['profile', 'student', 'enrollment', 'mentor'],
        allowedRoles: ['STUDENT'],
      },
    ],
  },
  {
    id: 'notesheet-module',
    title: 'NOTESHEET',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        to: '/dashboard',
        end: true,
        icon: LayoutDashboard,
        keywords: ['dashboard', 'home', 'overview', 'summary', 'kpi'],
        excludedRoles: ['STUDENT'],
      },
      {
        id: 'notesheet-queue',
        label: 'Notesheets',
        to: '/notesheets',
        end: true,
        icon: FilePenLine,
        keywords: ['notesheets', 'inbox', 'queue', 'registry', 'approvals'],
        excludedRoles: ['STUDENT', 'SUPER_ADMIN'],
      },
      {
        id: 'notesheet-verify',
        label: 'Verify Document',
        to: '/verify',
        icon: ShieldCheck,
        keywords: ['verify', 'qr', 'verification', 'authenticity'],
        excludedRoles: ['STUDENT', 'SUPER_ADMIN'],
      },
    ],
  },
  {
    id: 'administration-module',
    title: 'ADMINISTRATION',
    items: [
      {
        id: 'admin-users',
        label: 'Users & Roles',
        to: '/admin/users',
        icon: Users,
        keywords: ['users', 'roles', 'accounts', 'passwords', 'staff', 'admin'],
        allowedRoles: ['ADMIN'],
      },
      {
        id: 'admin-students',
        label: 'Students',
        to: '/admin/students',
        icon: GraduationCap,
        keywords: ['students', 'enrollment', 'mentor', 'csv', 'import', 'admin'],
        allowedRoles: ['ADMIN'],
      },
      {
        id: 'admin-logs',
        label: 'Audit & History Logs',
        to: '/admin/logs',
        icon: ScrollText,
        keywords: ['audit', 'history', 'logs', 'changes', 'trail', 'admin'],
        allowedRoles: ['ADMIN'],
      },
      {
        id: 'admin-reports',
        label: 'Reports',
        to: '/admin/reports',
        icon: BarChart3,
        keywords: ['reports', 'activity', 'logins', 'usage', 'csv', 'pdf', 'admin'],
        allowedRoles: ['ADMIN'],
      },
      {
        id: 'admin-tickets',
        label: 'Tickets & IT Report',
        to: '/admin/tickets',
        icon: Ticket,
        keywords: ['tickets', 'support', 'change requests', 'it', 'resolution', 'tkt'],
        allowedRoles: ['ADMIN'],
      },
      {
        id: 'admin-settings',
        label: 'Organization & Settings',
        to: '/admin/settings',
        icon: Settings,
        keywords: [
          'settings',
          'organization',
          'institutes',
          'departments',
          'offices',
          'branches',
          'system',
          'config',
          'admin',
        ],
        allowedRoles: ['ADMIN'],
      },
    ],
  },
  {
    id: 'platform-saas-module',
    title: 'PLATFORM SAAS',
    items: [
      {
        id: 'platform-tenants',
        label: 'Universities (SaaS)',
        to: '/admin/tenants',
        icon: Globe2,
        keywords: ['universities', 'saas', 'tenants', 'subdomains', 'onboarding'],
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        id: 'platform-security-logs',
        label: 'Password & Security Logs',
        to: '/admin/security-logs',
        icon: ShieldCheck,
        keywords: [
          'security',
          'password',
          'audit',
          'impersonation',
          'resets',
          'logs',
        ],
        allowedRoles: ['SUPER_ADMIN'],
      },
    ],
  },
] as const;
