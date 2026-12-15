import { ForbiddenException } from '@nestjs/common';
import {
  SCOPE_FIELD_NAMES,
  SUPER_ADMIN_ROLES,
} from '../constants';
import {
  AccessScope,
  DepartmentType,
  NotesheetRoutingMode,
  RoleCode,
} from '../enums';
import {
  AuthenticatedRequest,
  AuthenticatedUser,
  TenantScope,
} from '../interfaces';
import { getDefaultAccessScopeForRole } from './permissions.util';

function parsePositiveInt(raw: unknown, fieldName: string): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new ForbiddenException(`Invalid scope identifier for '${fieldName}'`);
  }
  return num;
}

function collectScopedValues(
  request: AuthenticatedRequest,
  fieldNames: readonly string[],
): number[] {
  const sources: unknown[] = [request.params, request.query, request.body];
  const values: number[] = [];

  for (const source of sources) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      continue;
    }

    const record = source as Record<string, unknown>;
    for (const fieldName of fieldNames) {
      const raw = record[fieldName];
      if (raw === undefined || raw === null || raw === '') {
        continue;
      }

      if (Array.isArray(raw)) {
        for (const item of raw) {
          if (item !== undefined && item !== null && item !== '') {
            values.push(parsePositiveInt(item, fieldName));
          }
        }
      } else {
        values.push(parsePositiveInt(raw, fieldName));
      }
    }
  }

  return values;
}

export function resolveTenantScope(user: AuthenticatedUser): TenantScope {
  if (SUPER_ADMIN_ROLES.has(user.role)) {
    return {
      universityId: user.universityId,
      accessScope: AccessScope.ALL_UNIVERSITY,
      instituteId: null,
      departmentId: null,
      officeId: null,
      isUniversityWide: true,
      isSuperAdmin: user.role === RoleCode.SUPER_ADMIN,
      assignmentEffectiveFrom: null,
    };
  }

  if (!user.universityId || user.universityId <= 0) {
    throw new ForbiddenException('User is not assigned to a valid university');
  }

  const parsedEffectiveFrom = user.assignmentEffectiveFrom
    ? new Date(user.assignmentEffectiveFrom)
    : null;
  const assignmentEffectiveFrom =
    parsedEffectiveFrom && !Number.isNaN(parsedEffectiveFrom.getTime())
      ? parsedEffectiveFrom
      : null;

  const effectiveScope =
    user.accessScope ?? getDefaultAccessScopeForRole(user.role);

  if (effectiveScope === AccessScope.ALL_UNIVERSITY) {
    return {
      universityId: user.universityId,
      accessScope: AccessScope.ALL_UNIVERSITY,
      instituteId: user.instituteId ?? null,
      departmentId: user.departmentId ?? null,
      officeId: user.officeId ?? null,
      isUniversityWide: true,
      isSuperAdmin: false,
      assignmentEffectiveFrom,
    };
  }

  if (effectiveScope === AccessScope.ALL_ACADEMIC) {
    return {
      universityId: user.universityId,
      accessScope: AccessScope.ALL_ACADEMIC,
      instituteId: user.instituteId ?? null,
      departmentId: user.departmentId ?? null,
      officeId: user.officeId ?? null,
      isUniversityWide: false,
      isSuperAdmin: false,
      assignmentEffectiveFrom,
    };
  }

  if (effectiveScope === AccessScope.INSTITUTE) {
    const resolvedInstituteId = user.instituteId ?? user.departmentId ?? null;
    if (!resolvedInstituteId || resolvedInstituteId <= 0) {
      throw new ForbiddenException(
        `Role '${user.role}' with Institute scope requires a valid institute assignment`,
      );
    }

    return {
      universityId: user.universityId,
      accessScope: AccessScope.INSTITUTE,
      instituteId: resolvedInstituteId,
      departmentId: user.departmentId ?? null,
      officeId: user.officeId ?? null,
      isUniversityWide: false,
      isSuperAdmin: false,
      assignmentEffectiveFrom,
    };
  }

  if (effectiveScope === AccessScope.OFFICE_BRANCH) {
    const resolvedOfficeId = user.officeId ?? user.departmentId ?? null;
    if (!resolvedOfficeId || resolvedOfficeId <= 0) {
      throw new ForbiddenException(
        `Role '${user.role}' with Office / Branch scope requires a valid office or branch assignment`,
      );
    }

    return {
      universityId: user.universityId,
      accessScope: AccessScope.OFFICE_BRANCH,
      instituteId: user.instituteId ?? null,
      departmentId: resolvedOfficeId,
      officeId: resolvedOfficeId,
      isUniversityWide: false,
      isSuperAdmin: false,
      assignmentEffectiveFrom,
    };
  }

  const resolvedDepartmentId = user.departmentId ?? user.officeId ?? null;
  if (!resolvedDepartmentId || resolvedDepartmentId <= 0) {
    throw new ForbiddenException(
      `Role '${user.role}' requires a valid department assignment`,
    );
  }

  return {
    universityId: user.universityId,
    accessScope: AccessScope.DEPARTMENT,
    instituteId: user.instituteId ?? null,
    departmentId: resolvedDepartmentId,
    officeId: user.officeId ?? null,
    isUniversityWide: false,
    isSuperAdmin: false,
    assignmentEffectiveFrom,
  };
}

export function enforceRequestScope(
  request: AuthenticatedRequest,
): TenantScope {
  const baseScope = resolveTenantScope(request.user);
  const suppliedUniversityIds = collectScopedValues(
    request,
    SCOPE_FIELD_NAMES.UNIVERSITY,
  );
  const suppliedDepartmentIds = collectScopedValues(
    request,
    SCOPE_FIELD_NAMES.DEPARTMENT,
  );

  if (baseScope.isSuperAdmin) {
    const explicitUniversityId = suppliedUniversityIds[0];
    const resolvedScope: TenantScope = {
      universityId: explicitUniversityId ?? request.tenant?.id ?? 0,
      accessScope: AccessScope.ALL_UNIVERSITY,
      instituteId: null,
      departmentId: suppliedDepartmentIds[0] ?? null,
      officeId: null,
      isUniversityWide: suppliedDepartmentIds.length === 0,
      isSuperAdmin: true,
      assignmentEffectiveFrom: null,
    };
    request.tenantScope = resolvedScope;
    return resolvedScope;
  }

  if (request.tenant && request.tenant.id !== baseScope.universityId) {
    throw new ForbiddenException(
      'Access denied: account does not belong to this university portal',
    );
  }

  for (const suppliedUniversityId of suppliedUniversityIds) {
    if (suppliedUniversityId !== baseScope.universityId) {
      throw new ForbiddenException(
        'Access denied: cannot access or mutate data outside your university',
      );
    }
  }

  if (
    !baseScope.isUniversityWide &&
    baseScope.accessScope !== AccessScope.INSTITUTE &&
    baseScope.accessScope !== AccessScope.ALL_ACADEMIC
  ) {
    for (const suppliedDepartmentId of suppliedDepartmentIds) {
      if (suppliedDepartmentId !== baseScope.departmentId) {
        throw new ForbiddenException(
          'Access denied: cannot access or mutate data outside your assigned unit',
        );
      }
    }
  }

  request.tenantScope = baseScope;
  return baseScope;
}

const ACADEMIC_UNIT_TYPES: ReadonlySet<DepartmentType> = new Set([
  DepartmentType.INSTITUTE,
  DepartmentType.DEPARTMENT,
]);

export function assertEntityInScope(
  scope: TenantScope,
  record: {
    universityId: number;
    instituteId?: number | null;
    departmentId?: number | null;
    institute?: { type?: DepartmentType | null } | null;
    department?: { type?: DepartmentType | null } | null;
  },
  resourceLabel = 'Record',
): void {
  if (record.universityId !== scope.universityId) {
    throw new ForbiddenException(
      `${resourceLabel} does not belong to your university`,
    );
  }

  if (scope.isSuperAdmin || scope.isUniversityWide) {
    return;
  }

  if (scope.accessScope === AccessScope.ALL_ACADEMIC) {
    const deptType = record.department?.type ?? null;
    const instType = record.institute?.type ?? null;
    const isAcademic =
      (deptType !== null && ACADEMIC_UNIT_TYPES.has(deptType)) ||
      (instType !== null && ACADEMIC_UNIT_TYPES.has(instType));
    if (!isAcademic) {
      throw new ForbiddenException(
        `${resourceLabel} belongs to a non-academic administrative unit outside your academic supervision scope`,
      );
    }
    return;
  }

  if (scope.accessScope === AccessScope.INSTITUTE && scope.instituteId) {
    const matchesInstitute =
      record.instituteId === scope.instituteId ||
      record.departmentId === scope.instituteId ||
      (scope.departmentId !== null && record.departmentId === scope.departmentId);
    if (!matchesInstitute) {
      throw new ForbiddenException(
        `${resourceLabel} does not belong to your institute`,
      );
    }
    return;
  }

  if (
    record.departmentId !== undefined &&
    record.departmentId !== scope.departmentId
  ) {
    throw new ForbiddenException(
      `${resourceLabel} does not belong to your department or office`,
    );
  }
}

export function assertNotesheetScopeAccess(
  scope: TenantScope,
  record: {
    universityId: number;
    instituteId?: number | null;
    departmentId?: number | null;
    targetUnitId?: number | null;
    initiatorUserId?: number;
    coInitiatorUserId?: number | null;
    routingMode?: NotesheetRoutingMode;
    currentStepRole?: RoleCode | null;
    institute?: { type?: DepartmentType | null } | null;
    department?: { type?: DepartmentType | null } | null;
  },
  actor?: AuthenticatedUser,
  resourceLabel = 'Notesheet',
): void {
  try {
    assertEntityInScope(scope, record, resourceLabel);
    return;
  } catch (err) {
    if (record.universityId !== scope.universityId) {
      throw err;
    }

    if (
      actor &&
      (record.initiatorUserId === actor.userId ||
        record.coInitiatorUserId === actor.userId)
    ) {
      return;
    }

    if (
      actor &&
      actor.role === RoleCode.RO_OFFICE &&
      (record.routingMode === NotesheetRoutingMode.DIRECT_TO_REGISTRAR ||
        record.currentStepRole === RoleCode.RO_OFFICE)
    ) {
      return;
    }

    if (
      record.targetUnitId &&
      (record.targetUnitId === scope.departmentId ||
        record.targetUnitId === scope.instituteId ||
        record.targetUnitId === scope.officeId)
    ) {
      return;
    }

    throw err;
  }
}

export function assertEntityEffectiveFrom(
  scope: TenantScope,
  record: {
    createdAt: Date;
    submittedAt?: Date | null;
    history?: Array<{ actedAt: Date }> | null;
  },
  resourceLabel = 'Record',
): void {
  if (scope.isSuperAdmin || !scope.assignmentEffectiveFrom) {
    return;
  }

  const effTime = scope.assignmentEffectiveFrom.getTime();
  if (record.createdAt && record.createdAt.getTime() >= effTime) {
    return;
  }
  if (record.submittedAt && record.submittedAt.getTime() >= effTime) {
    return;
  }
  if (
    Array.isArray(record.history) &&
    record.history.some((h) => h.actedAt && h.actedAt.getTime() >= effTime)
  ) {
    return;
  }

  throw new ForbiddenException(
    `${resourceLabel} was created and routed prior to your current assignment effective timestamp`,
  );
}

export function buildScopedFilter(
  scope: TenantScope,
  requestedDepartmentId?: number | null,
): { universityId: number; instituteId?: number; departmentId?: number } {
  const filter: {
    universityId: number;
    instituteId?: number;
    departmentId?: number;
  } = {
    universityId: scope.universityId,
  };

  if (
    scope.isUniversityWide ||
    scope.isSuperAdmin ||
    scope.accessScope === AccessScope.ALL_ACADEMIC
  ) {
    if (requestedDepartmentId && requestedDepartmentId > 0) {
      filter.departmentId = requestedDepartmentId;
    }
    return filter;
  }

  if (scope.accessScope === AccessScope.INSTITUTE && scope.instituteId) {
    filter.instituteId = scope.instituteId;
    if (requestedDepartmentId && requestedDepartmentId > 0) {
      filter.departmentId = requestedDepartmentId;
    }
    return filter;
  }

  filter.departmentId = scope.departmentId!;
  return filter;
}
