import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestAuditContext {
  isSuperAdminActor: boolean;
  isImpersonatedSession: boolean;
  impersonatedBy: number | null;
  impersonatedByEmail: string | null;
  impersonatedByName: string | null;
}

const auditContextStorage = new AsyncLocalStorage<RequestAuditContext>();

export function runWithAuditContext<T>(
  context: RequestAuditContext,
  fn: () => T,
): T {
  return auditContextStorage.run(context, fn);
}

export function getRequestAuditContext(): RequestAuditContext | undefined {
  return auditContextStorage.getStore();
}
