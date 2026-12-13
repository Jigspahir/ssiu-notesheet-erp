import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthenticatedRequest, TenantScope } from '../interfaces';

export const CurrentTenantScope = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantScope | undefined => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    return request.tenantScope;
  },
);
