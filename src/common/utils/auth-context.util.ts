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
  const isPlatformSuperAdmin = user.role.code === RoleCode.SUPER_ADMIN;
  return {
    userId: user.id,
    role: user.role.code,
    universityId: user.universityId,
    universityCode: isPlatformSuperAdmin
      ? 'JMG'
      : (user.university?.code ?? null),
    universityName: isPlatformSuperAdmin
      ? 'Jay Murlidhar Group'
      : (user.university?.name ?? null),
    instituteId: isPlatformSuperAdmin ? null : (user.instituteId ?? null),
    instituteCode: isPlatformSuperAdmin ? null : (user.institute?.code ?? null),
    instituteName: isPlatformSuperAdmin ? null : (user.institute?.name ?? null),
    departmentId: isPlatformSuperAdmin ? null : (user.departmentId ?? null),
    departmentCode: isPlatformSuperAdmin ? null : (user.department?.code ?? null),
    departmentName: isPlatformSuperAdmin ? null : (user.department?.name ?? null),
    officeId: isPlatformSuperAdmin ? null : (user.officeId ?? null),
    officeCode: isPlatformSuperAdmin ? null : (user.office?.code ?? null),
    officeName: isPlatformSuperAdmin ? null : (user.office?.name ?? null),
    accessScope:
      user.accessScope ?? getDefaultAccessScopeForRole(user.role.code),
    permissions: normalizeUserPermissions(user.permissions, user.role.code),
    assignmentEffectiveFrom: isPlatformSuperAdmin
      ? null
      : user.assignmentEffectiveFrom
        ? user.assignmentEffectiveFrom.toISOString()
        : null,
    canViewPriorHistory: isPlatformSuperAdmin
      ? false
      : Boolean(user.canViewPriorHistory),
    canRouteDirectRegistrar: isPlatformSuperAdmin
      ? false
      : Boolean(user.canRouteDirectRegistrar),
    isSuperAdmin: isPlatformSuperAdmin,
    email: user.email,
    fullName: user.fullName,
  };
}
