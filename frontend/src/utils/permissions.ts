import type {
  AccessScope,
  DepartmentType,
  RoleCode,
  UserModulePermissions,
} from '../types/notesheet.types';

export const ACCESS_SCOPE_LABELS: Record<
  AccessScope,
  { label: string; shortLabel: string; description: string }
> = {
  ALL_UNIVERSITY: {
    label: 'All University',
    shortLabel: 'All University',
    description: 'Access across all institutes, departments, offices & branches',
  },
  ALL_ACADEMIC: {
    label: 'All Academic Institutes',
    shortLabel: 'All Academic',
    description: 'Access across all active academic institutes and departments',
  },
  INSTITUTE: {
    label: 'Specific Institute',
    shortLabel: 'Institute',
    description: 'Scoped to the assigned institute and its departments',
  },
  DEPARTMENT: {
    label: 'Specific Department',
    shortLabel: 'Department',
    description: 'Scoped strictly to the assigned academic department',
  },
  OFFICE_BRANCH: {
    label: 'Specific Office / Branch',
    shortLabel: 'Office / Branch',
    description: 'Scoped strictly to the assigned administrative office or branch',
  },
};

export const DEPARTMENT_TYPE_META: Record<
  DepartmentType,
  { label: string; plural: string }
> = {
  INSTITUTE: { label: 'Institute', plural: 'Institutes' },
  DEPARTMENT: { label: 'Department', plural: 'Departments' },
  OFFICE: { label: 'Office', plural: 'Offices' },
  BRANCH: { label: 'Branch', plural: 'Branches' },
};

export function getDefaultAccessScopeForRole(role: RoleCode): AccessScope {
  switch (role) {
    case 'SUPER_ADMIN':
    case 'ADMIN':
    case 'RO_OFFICE':
    case 'VICE_PRESIDENT':
    case 'PRESIDENT':
    case 'ACCOUNTS':
      return 'ALL_UNIVERSITY';
    case 'ACADEMIC_HEAD':
      return 'ALL_ACADEMIC';
    case 'HOI':
      return 'INSTITUTE';
    case 'HOD':
    case 'FACULTY':
    case 'STUDENT':
    default:
      return 'DEPARTMENT';
  }
}

export function getDefaultPermissionsForRole(role: RoleCode): UserModulePermissions {
  switch (role) {
    case 'SUPER_ADMIN':
    case 'ADMIN':
      return {
        notesheets: { view: true, create: true, approve: false, export: true },
        reports: { view: true, export: true },
        users: { manage: true },
        audit: { view: true },
        organization: { setup: true },
      };
    case 'VICE_PRESIDENT':
    case 'PRESIDENT':
      return {
        notesheets: { view: true, create: true, approve: true, export: true },
        reports: { view: true, export: true },
        users: { manage: false },
        audit: { view: false },
        organization: { setup: false },
      };
    case 'ACADEMIC_HEAD':
      return {
        notesheets: { view: true, create: false, approve: false, export: true },
        reports: { view: true, export: true },
        users: { manage: false },
        audit: { view: false },
        organization: { setup: false },
      };
    case 'ACCOUNTS':
      return {
        notesheets: { view: true, create: false, approve: false, export: true },
        reports: { view: true, export: true },
        users: { manage: false },
        audit: { view: false },
        organization: { setup: false },
      };
    case 'RO_OFFICE':
    case 'HOI':
    case 'HOD':
      return {
        notesheets: { view: true, create: true, approve: true, export: true },
        reports: { view: false, export: false },
        users: { manage: false },
        audit: { view: false },
        organization: { setup: false },
      };
    case 'STUDENT':
      return {
        notesheets: { view: false, create: false, approve: false, export: false },
        reports: { view: false, export: false },
        users: { manage: false },
        audit: { view: false },
        organization: { setup: false },
      };
    case 'FACULTY':
    default:
      return {
        notesheets: { view: true, create: true, approve: false, export: true },
        reports: { view: false, export: false },
        users: { manage: false },
        audit: { view: false },
        organization: { setup: false },
      };
  }
}

export function clonePermissions(perms: UserModulePermissions): UserModulePermissions {
  return {
    notesheets: { ...perms.notesheets },
    reports: { ...perms.reports },
    users: { ...perms.users },
    audit: { ...perms.audit },
    organization: { ...perms.organization },
  };
}

export function countEnabledPermissions(perms: UserModulePermissions): number {
  return [
    perms.notesheets.view,
    perms.notesheets.create,
    perms.notesheets.approve,
    perms.notesheets.export,
    perms.reports.view,
    perms.reports.export,
    perms.users.manage,
    perms.audit.view,
    perms.organization.setup,
  ].filter(Boolean).length;
}

export function generateStrongTempPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!%*?';
  const all = upper + lower + digits + symbols;

  const pick = (chars: string) =>
    chars.charAt(Math.floor(Math.random() * chars.length));

  const required = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (required.length < length) {
    required.push(pick(all));
  }

  for (let i = required.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [required[i], required[j]] = [required[j], required[i]];
  }
  return required.join('');
}
