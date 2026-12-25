import { RoleCode } from '../enums';

export const TABLE_NAMES = {
  UNIVERSITIES: 'universities',
  ROLES: 'roles',
  DEPARTMENTS: 'departments',
  COURSES: 'courses',
  SEMESTERS: 'semesters',
  SUBJECTS: 'subjects',
  USERS: 'users',
  AUDIT_LOGS: 'audit_logs',
  NOTESHEETS: 'notesheets',
  NOTESHEET_ITEMS: 'notesheet_items',
  NOTESHEET_ATTACHMENTS: 'notesheet_attachments',
  NOTESHEET_HISTORY: 'notesheet_history',
  DOCUMENT_SEQUENCES: 'document_sequences',
  USER_ASSIGNMENT_HISTORY: 'user_assignment_history',
  PROFILE_CHANGE_REQUESTS: 'profile_change_requests',
  NOTIFICATIONS: 'notifications',
  SAAS_INVOICES: 'saas_invoices',
  NOTESHEET_CATEGORIES: 'notesheet_categories',
  ACADEMIC_BATCHES: 'academic_batches',
  STUDENT_ENROLLMENTS: 'student_enrollments',
  ACADEMIC_SUBJECTS: 'academic_subjects',
  ACADEMIC_TIMETABLE: 'academic_timetable',
  ATTENDANCE_RECORDS: 'attendance_records',
  ACADEMIC_MATERIALS: 'academic_materials',
  ACADEMIC_CALENDAR_EVENTS: 'academic_calendar_events',
  BOS_SYLLABUS_VERSIONS: 'bos_syllabus_versions',
  FACULTY_WORKLOAD_RULES: 'faculty_workload_rules',
  ATTENDANCE_AUDIT_LOGS: 'attendance_audit_logs',
  ATTENDANCE_OVERRIDE_REQUESTS: 'attendance_override_requests',
} as const;

export const DECIMAL_PRECISION = {
  MONEY: { precision: 14, scale: 2 },
  QUANTITY: { precision: 12, scale: 2 },
  CREDITS: { precision: 4, scale: 1 },
} as const;

export const NOTESHEET_WORKFLOW_ORDER: readonly RoleCode[] = [
  RoleCode.FACULTY,
  RoleCode.HOD,
  RoleCode.HOI,
  RoleCode.RO_OFFICE,
  RoleCode.VICE_PRESIDENT,
] as const;

export interface RoleMetadata {
  code: RoleCode;
  name: string;
  description: string;
  hierarchyLevel: number;
  isSystem: boolean;
}

export const ROLE_DEFINITIONS: readonly RoleMetadata[] = [
  {
    code: RoleCode.SUPER_ADMIN,
    name: 'Platform Super Admin',
    description:
      'Jay Murlidhar Group SaaS owner managing all onboarded university portals',
    hierarchyLevel: 100,
    isSystem: true,
  },
  {
    code: RoleCode.ADMIN,
    name: 'System Administrator',
    description: 'University-level administrative access',
    hierarchyLevel: 99,
    isSystem: true,
  },
  {
    code: RoleCode.PRESIDENT,
    name: 'President',
    description: 'University executive head with institution-wide oversight',
    hierarchyLevel: 90,
    isSystem: true,
  },
  {
    code: RoleCode.FACULTY,
    name: 'Faculty / Staff',
    description: 'Academic faculty or staff member initiating notesheets',
    hierarchyLevel: 1,
    isSystem: true,
  },
  {
    code: RoleCode.HOD,
    name: 'Head of Department',
    description: 'Departmental reviewer and first-level approving authority',
    hierarchyLevel: 2,
    isSystem: true,
  },
  {
    code: RoleCode.HOI,
    name: 'Principal / Head of Institute',
    description: 'Institute-level reviewing and forwarding authority',
    hierarchyLevel: 3,
    isSystem: true,
  },
  {
    code: RoleCode.RO_OFFICE,
    name: 'Registrar Office',
    description: 'Registrar / Deputy Registrar office endorsement and inward tracking',
    hierarchyLevel: 4,
    isSystem: true,
  },
  {
    code: RoleCode.VICE_PRESIDENT,
    name: 'Vice President',
    description: 'Executive authority for final sanction and approval',
    hierarchyLevel: 5,
    isSystem: true,
  },
  {
    code: RoleCode.ACADEMIC_HEAD,
    name: 'Academic Head',
    description:
      'Academic supervision across all active academic institutes and departments',
    hierarchyLevel: 6,
    isSystem: true,
  },
  {
    code: RoleCode.ACCOUNTS,
    name: 'Accounts Department',
    description:
      'Financial verification and payment disbursement across approved notesheets',
    hierarchyLevel: 7,
    isSystem: true,
  },
  {
    code: RoleCode.STUDENT,
    name: 'Student',
    description:
      'Student portal access for academic profile and assigned mentor summary',
    hierarchyLevel: 8,
    isSystem: true,
  },
] as const;
