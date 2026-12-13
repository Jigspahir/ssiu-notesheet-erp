import { ForbiddenException } from '@nestjs/common';
import {
  DEPARTMENT_SCOPED_ROLES,
  SCOPE_FIELD_NAMES,
  SUPER_ADMIN_ROLES,
  UNIVERSITY_WIDE_ROLES,
} from '../constants';
import {
  AuthenticatedRequest,
  AuthenticatedUser,
  TenantScope,
} from '../interfaces';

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
      departmentId: null,
      isUniversityWide: true,
      isSuperAdmin: true,
    };
  }

  if (!user.universityId || user.universityId <= 0) {
    throw new ForbiddenException('User is not assigned to a valid university');
  }

  if (UNIVERSITY_WIDE_ROLES.has(user.role)) {
    return {
      universityId: user.universityId,
      departmentId: null,
      isUniversityWide: true,
      isSuperAdmin: false,
    };
  }

  if (DEPARTMENT_SCOPED_ROLES.has(user.role)) {
    if (!user.departmentId || user.departmentId <= 0) {
      throw new ForbiddenException(
        `Role '${user.role}' requires a valid department assignment`,
      );
    }

    return {
      universityId: user.universityId,
      departmentId: user.departmentId,
      isUniversityWide: false,
      isSuperAdmin: false,
    };
  }

  throw new ForbiddenException(`Unsupported role '${user.role}' for tenant scoping`);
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
    const resolvedScope: TenantScope = {
      universityId: suppliedUniversityIds[0] ?? baseScope.universityId,
      departmentId: suppliedDepartmentIds[0] ?? null,
      isUniversityWide: suppliedDepartmentIds.length === 0,
      isSuperAdmin: true,
    };
    request.tenantScope = resolvedScope;
    return resolvedScope;
  }

  for (const suppliedUniversityId of suppliedUniversityIds) {
    if (suppliedUniversityId !== baseScope.universityId) {
      throw new ForbiddenException(
        'Access denied: cannot access or mutate data outside your university',
      );
    }
  }

  if (!baseScope.isUniversityWide) {
    for (const suppliedDepartmentId of suppliedDepartmentIds) {
      if (suppliedDepartmentId !== baseScope.departmentId) {
        throw new ForbiddenException(
          'Access denied: cannot access or mutate data outside your department',
        );
      }
    }
  }

  request.tenantScope = baseScope;
  return baseScope;
}

export function assertEntityInScope(
  scope: TenantScope,
  record: { universityId: number; departmentId?: number | null },
  resourceLabel = 'Record',
): void {
  if (scope.isSuperAdmin) {
    return;
  }

  if (record.universityId !== scope.universityId) {
    throw new ForbiddenException(
      `${resourceLabel} does not belong to your university`,
    );
  }

  if (
    !scope.isUniversityWide &&
    record.departmentId !== undefined &&
    record.departmentId !== scope.departmentId
  ) {
    throw new ForbiddenException(
      `${resourceLabel} does not belong to your department`,
    );
  }
}

export function buildScopedFilter(
  scope: TenantScope,
  requestedDepartmentId?: number | null,
): { universityId: number; departmentId?: number } {
  const filter: { universityId: number; departmentId?: number } = {
    universityId: scope.universityId,
  };

  if (!scope.isUniversityWide && !scope.isSuperAdmin) {
    filter.departmentId = scope.departmentId!;
  } else if (requestedDepartmentId && requestedDepartmentId > 0) {
    filter.departmentId = requestedDepartmentId;
  }

  return filter;
}
