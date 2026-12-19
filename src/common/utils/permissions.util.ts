import { AccessScope, RoleCode } from '../enums';

export interface UserModulePermissions {
  notesheets: {
    view: boolean;
    create: boolean;
    approve: boolean;
    export: boolean;
  };
  reports: {
    view: boolean;
    export: boolean;
  };
  users: {
    manage: boolean;
  };
  audit: {
    view: boolean;
  };
  organization: {
    setup: boolean;
  };
}

export function getDefaultAccessScopeForRole(role: RoleCode): AccessScope {
  switch (role) {
    case RoleCode.SUPER_ADMIN:
    case RoleCode.ADMIN:
    case RoleCode.RO_OFFICE:
    case RoleCode.VICE_PRESIDENT:
    case RoleCode.PRESIDENT:
    case RoleCode.ACCOUNTS:
      return AccessScope.ALL_UNIVERSITY;
    case RoleCode.ACADEMIC_HEAD:
      return AccessScope.ALL_ACADEMIC;
    case RoleCode.HOI:
      return AccessScope.INSTITUTE;
    case RoleCode.HOD:
    case RoleCode.FACULTY:
    case RoleCode.STUDENT:
    default:
      return AccessScope.DEPARTMENT;
  }
}

export function getDefaultPermissionsForRole(role: RoleCode): UserModulePermissions {
  switch (role) {
    case RoleCode.SUPER_ADMIN:
    case RoleCode.ADMIN:
      return {
        notesheets: { view: true, create: true, approve: false, export: true },
        reports: { view: true, export: true },
        users: { manage: true },
        audit: { view: true },
        organization: { setup: true },
      };
    case RoleCode.VICE_PRESIDENT:
    case RoleCode.PRESIDENT:
      return {
        notesheets: { view: true, create: true, approve: true, export: true },
        reports: { view: true, export: true },
        users: { manage: false },
        audit: { view: false },
        organization: { setup: false },
      };
    case RoleCode.ACADEMIC_HEAD:
    case RoleCode.ACCOUNTS:
      return {
        notesheets: { view: true, create: false, approve: false, export: true },
        reports: { view: true, export: true },
        users: { manage: false },
        audit: { view: false },
        organization: { setup: false },
      };
    case RoleCode.RO_OFFICE:
    case RoleCode.HOI:
    case RoleCode.HOD:
      return {
        notesheets: { view: true, create: true, approve: true, export: true },
        reports: { view: false, export: false },
        users: { manage: false },
        audit: { view: false },
        organization: { setup: false },
      };
    case RoleCode.STUDENT:
      return {
        notesheets: { view: false, create: false, approve: false, export: false },
        reports: { view: false, export: false },
        users: { manage: false },
        audit: { view: false },
        organization: { setup: false },
      };
    case RoleCode.FACULTY:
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

export function normalizeUserPermissions(
  raw: unknown,
  role: RoleCode,
): UserModulePermissions {
  const defaults = getDefaultPermissionsForRole(role);
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }

  const candidate = raw as Record<string, unknown>;
  const ns = (candidate.notesheets ?? {}) as Record<string, unknown>;
  const rpt = (candidate.reports ?? {}) as Record<string, unknown>;
  const usr = (candidate.users ?? {}) as Record<string, unknown>;
  const aud = (candidate.audit ?? {}) as Record<string, unknown>;
  const org = (candidate.organization ?? {}) as Record<string, unknown>;

  return {
    notesheets: {
      view: typeof ns.view === 'boolean' ? ns.view : defaults.notesheets.view,
      create: typeof ns.create === 'boolean' ? ns.create : defaults.notesheets.create,
      approve: typeof ns.approve === 'boolean' ? ns.approve : defaults.notesheets.approve,
      export: typeof ns.export === 'boolean' ? ns.export : defaults.notesheets.export,
    },
    reports: {
      view: typeof rpt.view === 'boolean' ? rpt.view : defaults.reports.view,
      export: typeof rpt.export === 'boolean' ? rpt.export : defaults.reports.export,
    },
    users: {
      manage: typeof usr.manage === 'boolean' ? usr.manage : defaults.users.manage,
    },
    audit: {
      view: typeof aud.view === 'boolean' ? aud.view : defaults.audit.view,
    },
    organization: {
      setup: typeof org.setup === 'boolean' ? org.setup : defaults.organization.setup,
    },
  };
}
