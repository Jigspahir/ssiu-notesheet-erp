import {
  BarChart3,
  BookOpen,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FilePenLine,
  FolderOpen,
  Globe2,
  GraduationCap,
  Layers,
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
  children?: readonly NavItem[];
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
      {
        id: 'student-academic',
        label: 'Academic',
        to: '/student/academic/subjects',
        icon: BookOpen,
        keywords: [
          'academic',
          'subjects',
          'timetable',
          'attendance',
          'material',
          'notes',
          'assignments',
        ],
        allowedRoles: ['STUDENT'],
        children: [
          {
            id: 'student-academic-subjects',
            label: 'My Subjects',
            to: '/student/academic/subjects',
            icon: BookOpen,
            keywords: ['subjects', 'faculty', 'course', 'credits'],
            allowedRoles: ['STUDENT'],
          },
          {
            id: 'student-academic-timetable',
            label: 'Timetable',
            to: '/student/academic/timetable',
            icon: CalendarDays,
            keywords: ['timetable', 'schedule', 'lectures', 'classes'],
            allowedRoles: ['STUDENT'],
          },
          {
            id: 'student-academic-attendance',
            label: 'Attendance',
            to: '/student/academic/attendance',
            icon: ClipboardCheck,
            keywords: ['attendance', 'percentage', 'present', 'absent'],
            allowedRoles: ['STUDENT'],
          },
          {
            id: 'student-academic-materials',
            label: 'Study Material',
            to: '/student/academic/materials',
            icon: FolderOpen,
            keywords: ['study', 'material', 'notes', 'assignments', 'pdf'],
            allowedRoles: ['STUDENT'],
          },
        ],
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
    id: 'faculty-academic-module',
    title: 'ACADEMIC DESK',
    items: [
      {
        id: 'faculty-academic',
        label: 'Academic Desk',
        to: '/faculty/academic/attendance',
        icon: BookOpen,
        keywords: [
          'academic',
          'attendance',
          'mark',
          'materials',
          'assignments',
          'report',
          'defaulter',
        ],
        allowedRoles: ['FACULTY', 'HOD', 'HOI'],
        children: [
          {
            id: 'faculty-academic-attendance',
            label: 'Mark Attendance',
            to: '/faculty/academic/attendance',
            icon: ClipboardCheck,
            keywords: ['attendance', 'mark', 'present', 'absent', 'od'],
            allowedRoles: ['FACULTY', 'HOD'],
          },
          {
            id: 'faculty-academic-materials',
            label: 'Materials & Assignments',
            to: '/faculty/academic/materials',
            icon: FolderOpen,
            keywords: ['materials', 'notes', 'assignments', 'upload'],
            allowedRoles: ['FACULTY', 'HOD'],
          },
          {
            id: 'faculty-academic-report',
            label: 'Attendance Report',
            to: '/faculty/academic/report',
            icon: ClipboardList,
            keywords: ['report', 'attendance', '75%', 'low', 'defaulter'],
            allowedRoles: ['FACULTY', 'HOD'],
          },
          {
            id: 'faculty-academic-approvals',
            label: 'Extra Lecture Approvals',
            to: '/faculty/academic/approvals',
            icon: ShieldCheck,
            keywords: ['extra', 'lecture', 'approval', 'hod', 'hoi', 'holiday'],
            allowedRoles: ['FACULTY', 'HOD', 'HOI'],
          },
        ],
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
        id: 'admin-academic',
        label: 'Academic Setup',
        to: '/admin/academic/batches',
        icon: BookOpen,
        keywords: [
          'academic',
          'batches',
          'enrollment',
          'subjects',
          'faculty',
          'timetable',
        ],
        allowedRoles: ['ADMIN'],
        children: [
          {
            id: 'admin-academic-batches',
            label: 'Batches / Divisions',
            to: '/admin/academic/batches',
            icon: Layers,
            keywords: ['batches', 'division', 'semester', 'program'],
            allowedRoles: ['ADMIN'],
          },
          {
            id: 'admin-academic-subjects',
            label: 'Subjects & Faculty',
            to: '/admin/academic/subjects',
            icon: BookOpen,
            keywords: ['subjects', 'faculty', 'mapping', 'course'],
            allowedRoles: ['ADMIN'],
          },
          {
            id: 'admin-academic-enrollments',
            label: 'Student Enrollment',
            to: '/admin/academic/enrollments',
            icon: Users,
            keywords: ['enrollment', 'students', 'batch', 'mentor'],
            allowedRoles: ['ADMIN'],
          },
          {
            id: 'admin-academic-timetable',
            label: 'Weekly Timetable',
            to: '/admin/academic/timetable',
            icon: CalendarClock,
            keywords: ['timetable', 'schedule', 'slots', 'room', 'publish'],
            allowedRoles: ['ADMIN'],
          },
          {
            id: 'admin-academic-calendar',
            label: 'Academic Calendar',
            to: '/admin/academic/calendar',
            icon: CalendarDays,
            keywords: ['calendar', 'holiday', 'exam', 'vacation'],
            allowedRoles: ['ADMIN'],
          },
          {
            id: 'admin-academic-governance',
            label: 'BoS & Workload',
            to: '/admin/academic/governance',
            icon: ClipboardList,
            keywords: ['bos', 'syllabus', 'workload', 'hours', 'rules'],
            allowedRoles: ['ADMIN'],
          },
        ],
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
