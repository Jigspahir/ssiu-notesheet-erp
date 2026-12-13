import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { METADATA_KEYS } from '../constants';
import { RoleCode } from '../enums';
import { AuthenticatedRequest } from '../interfaces';
import { isRoutePublic } from '../utils';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (isRoutePublic(this.reflector, context)) {
      return true;
    }

    const requiredRoles = this.reflector.getAllAndOverride<RoleCode[]>(
      METADATA_KEYS.ROLES,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) {
      throw new UnauthorizedException('Authentication context is missing');
    }

    if (!requiredRoles.includes(request.user.role)) {
      throw new ForbiddenException(
        `Role '${request.user.role}' is not authorized for this resource`,
      );
    }

    return true;
  }
}
