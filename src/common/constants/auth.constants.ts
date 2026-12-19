import { RoleCode } from '../enums';

export const DEPARTMENT_SCOPED_ROLES: ReadonlySet<RoleCode> = new Set([
  RoleCode.FACULTY,
  RoleCode.HOD,
  RoleCode.HOI,
]);

export const UNIVERSITY_WIDE_ROLES: ReadonlySet<RoleCode> = new Set([
  RoleCode.RO_OFFICE,
  RoleCode.VICE_PRESIDENT,
  RoleCode.PRESIDENT,
]);

export const SUPER_ADMIN_ROLES: ReadonlySet<RoleCode> = new Set([
  RoleCode.SUPER_ADMIN,
  RoleCode.ADMIN,
]);

export const METADATA_KEYS = {
  IS_PUBLIC: 'isPublic',
  ROLES: 'roles',
  SKIP_TENANT_CHECK: 'skipTenantCheck',
  SUPER_ADMIN_ONLY: 'superAdminOnly',
} as const;

export const SCOPE_FIELD_NAMES = {
  UNIVERSITY: ['universityId', 'university_id'] as const,
  DEPARTMENT: ['departmentId', 'department_id'] as const,
} as const;

export const SENSITIVE_AUDIT_FIELDS: ReadonlySet<string> = new Set([
  'password',
  'passwordHash',
  'password_hash',
  'accessToken',
  'token',
]);
