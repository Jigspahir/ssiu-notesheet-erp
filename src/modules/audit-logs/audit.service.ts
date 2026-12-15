import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { SENSITIVE_AUDIT_FIELDS } from '../../common/constants';
import { AuditAction } from '../../common/enums';
import { AuditLog } from '../core/entities';
import { getRequestAuditContext } from './audit-context';

export interface CreateAuditLogInput {
  universityId?: number | null;
  userId?: number | null;
  action: AuditAction;
  tableName: string;
  recordId: string | number;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt?: Date;
}

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
  ) {}

  async log(
    input: CreateAuditLogInput,
    manager?: EntityManager,
  ): Promise<AuditLog> {
    const repository = manager
      ? manager.getRepository(AuditLog)
      : this.auditLogRepository;

    const auditCtx = getRequestAuditContext();
    let mergedNewValues = input.newValues ?? null;
    if (auditCtx && (auditCtx.isImpersonatedSession || auditCtx.isSuperAdminActor)) {
      mergedNewValues = {
        ...(mergedNewValues ?? {}),
        platformInternal: true,
        ...(auditCtx.isImpersonatedSession
          ? {
              impersonatedSession: true,
              impersonatedBy: auditCtx.impersonatedBy,
              impersonatedByEmail: auditCtx.impersonatedByEmail,
              impersonatedByName: auditCtx.impersonatedByName,
            }
          : {}),
        ...(auditCtx.isSuperAdminActor ? { superAdminAction: true } : {}),
      };
    }

    const entry = repository.create({
      universityId: input.universityId ?? null,
      actorUserId: input.userId ?? null,
      action: input.action,
      entityName: input.tableName.slice(0, 100),
      entityId: String(input.recordId).slice(0, 64),
      oldValues: this.sanitizePayload(input.oldValues),
      newValues: this.sanitizePayload(mergedNewValues),
      ipAddress: input.ipAddress ? input.ipAddress.slice(0, 45) : null,
      userAgent: input.userAgent ? input.userAgent.slice(0, 500) : null,
      ...(input.createdAt ? { createdAt: input.createdAt } : {}),
    });

    return repository.save(entry);
  }

  private sanitizePayload(
    payload?: Record<string, unknown> | null,
  ): Record<string, unknown> | null {
    if (!payload) {
      return null;
    }

    const sanitized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(payload)) {
      if (SENSITIVE_AUDIT_FIELDS.has(key)) {
        sanitized[key] = '[REDACTED]';
      } else if (value instanceof Date) {
        sanitized[key] = value.toISOString();
      } else if (value && typeof value === 'object' && !Array.isArray(value)) {
        sanitized[key] = this.sanitizePayload(value as Record<string, unknown>);
      } else {
        sanitized[key] = value;
      }
    }
    return sanitized;
  }
}
