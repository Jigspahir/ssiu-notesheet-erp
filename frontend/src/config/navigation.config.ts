import {
  BarChart3,
  FilePenLine,
  LayoutDashboard,
  ScrollText,
  Settings,
  ShieldCheck,
  Ticket,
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
}

export interface NavSection {
  id: string;
  title?: string;
  items: readonly NavItem[];
}

export const ROLE_PORTAL_LABELS: Record<RoleCode, string> = {
  ADMIN: 'ADMIN PORTAL',
  FACULTY: 'FACULTY PORTAL',
  HOD: 'HOD PORTAL',
  HOI: 'HOI PORTAL',
  RO_OFFICE: 'R.O OFFICE PORTAL',
  VICE_PRESIDENT: 'VICE PRESIDENT PORTAL',
  ACADEMIC_HEAD: 'ACADEMIC HEAD PORTAL',
  ACCOUNTS: 'ACCOUNTS PORTAL',
};

// Centralized sidebar configuration. Future ERP modules can append sections/items here.
export const SIDEBAR_SECTIONS: readonly NavSection[] = [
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
      },
      {
        id: 'notesheet-queue',
        label: 'Notesheets',
        to: '/notesheets',
        end: true,
        icon: FilePenLine,
        keywords: ['notesheets', 'inbox', 'queue', 'registry', 'approvals'],
      },
      {
        id: 'notesheet-verify',
        label: 'Verify Document',
        to: '/verify',
        icon: ShieldCheck,
        keywords: ['verify', 'qr', 'verification', 'authenticity'],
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
] as const;
