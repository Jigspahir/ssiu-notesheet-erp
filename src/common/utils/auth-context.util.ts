import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { METADATA_KEYS } from '../constants';
import { RoleCode } from '../enums';
import { AuthenticatedUser } from '../interfaces';
import { User } from '../../modules/core/entities';
import {
  getDefaultAccessScopeForRole,
  normalizeUserPermissions,
} from './permissions.util';

export function isRoutePublic(
  reflector: Reflector,
  context: ExecutionContext,
): boolean {
  return Boolean(
    reflector.getAllAndOverride<boolean>(METADATA_KEYS.IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]),
  );
}

export function toAuthenticatedUser(user: User): AuthenticatedUser {
  return {
    userId: user.id,
    role: user.role.code,
    universityId: user.universityId,
    universityCode: user.university?.code ?? null,
    universityName: user.university?.name ?? null,
    instituteId: user.instituteId ?? null,
    instituteCode: user.institute?.code ?? null,
    instituteName: user.institute?.name ?? null,
    departmentId: user.departmentId ?? null,
    departmentCode: user.department?.code ?? null,
    departmentName: user.department?.name ?? null,
    officeId: user.officeId ?? null,
    officeCode: user.office?.code ?? null,
    officeName: user.office?.name ?? null,
    accessScope: user.accessScope ?? getDefaultAccessScopeForRole(user.role.code),
    permissions: normalizeUserPermissions(user.permissions, user.role.code),
    assignmentEffectiveFrom: user.assignmentEffectiveFrom
      ? user.assignmentEffectiveFrom.toISOString()
      : null,
    canViewPriorHistory: Boolean(user.canViewPriorHistory),
    canRouteDirectRegistrar: Boolean(user.canRouteDirectRegistrar),
    isSuperAdmin: user.role.code === RoleCode.SUPER_ADMIN,
    email: user.email,
    fullName: user.fullName,
  };
}
