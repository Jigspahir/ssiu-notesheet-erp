import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { RoleCode } from '../enums';
import type { AuthenticatedRequest } from '../interfaces';
import { runWithAuditContext } from '../../modules/audit-logs/audit-context';

@Injectable()
export class AuditContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request?.user;

    if (!user) {
      return next.handle();
    }

    const isSuperAdminActor = user.role === RoleCode.SUPER_ADMIN;
    const isImpersonatedSession = Boolean(user.impersonatedBy);

    if (!isSuperAdminActor && !isImpersonatedSession) {
      return next.handle();
    }

    return new Observable((subscriber) =>
      runWithAuditContext(
        {
          isSuperAdminActor,
          isImpersonatedSession,
          impersonatedBy: user.impersonatedBy ?? null,
          impersonatedByEmail: user.impersonatedByEmail ?? null,
          impersonatedByName: user.impersonatedByName ?? null,
        },
        () => next.handle().subscribe(subscriber),
      ),
    );
  }
}
