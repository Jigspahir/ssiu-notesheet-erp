import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { METADATA_KEYS } from '../constants';
import { AuthenticatedUser } from '../interfaces';
import { User } from '../../modules/core/entities';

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
    departmentId: user.departmentId ?? null,
    departmentCode: user.department?.code ?? null,
    departmentName: user.department?.name ?? null,
    email: user.email,
    fullName: user.fullName,
  };
}
