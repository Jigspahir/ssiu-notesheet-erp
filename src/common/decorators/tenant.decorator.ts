import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { METADATA_KEYS } from '../constants';
import type { AuthenticatedRequest, TenantContext } from '../interfaces';

export const SkipTenantCheck = () =>
  SetMetadata(METADATA_KEYS.SKIP_TENANT_CHECK, true);

export const SuperAdminOnly = () =>
  SetMetadata(METADATA_KEYS.SUPER_ADMIN_ONLY, true);

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantContext | undefined => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    return request.tenant;
  },
);
