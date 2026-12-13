import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { AuditAction, SequenceType } from '../../../common/enums';
import { AuditService } from '../../audit-logs';

export interface GenerateSequenceInput {
  universityId: number;
  sequenceType: SequenceType;
  prefix: string;
  actorUserId: number;
  date?: Date;
}

interface SequenceLockRow {
  id: number;
  last_number: number;
}

@Injectable()
export class DocumentSequenceService {
  constructor(private readonly auditService: AuditService) {}

  async generateNextNumber(
    manager: EntityManager,
    input: GenerateSequenceInput,
  ): Promise<string> {
    const cleanPrefix = input.prefix
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '-');
    const targetDate = input.date ?? new Date();
    const yearMonth = this.formatMonthYear(targetDate);

    // Ensure sequence row exists without race conditions, then lock it with FOR UPDATE.
    await manager.query(
      `INSERT INTO \`${TABLE_NAMES.DOCUMENT_SEQUENCES}\`
         (\`university_id\`, \`sequence_type\`, \`prefix\`, \`year_month\`, \`last_number\`)
       VALUES (?, ?, ?, ?, 0)
       ON DUPLICATE KEY UPDATE \`last_number\` = \`last_number\``,
      [input.universityId, input.sequenceType, cleanPrefix, yearMonth],
    );

    const rows = (await manager.query(
      `SELECT \`id\`, \`last_number\`
       FROM \`${TABLE_NAMES.DOCUMENT_SEQUENCES}\`
       WHERE \`university_id\` = ?
         AND \`sequence_type\` = ?
         AND \`prefix\` = ?
         AND \`year_month\` = ?
       FOR UPDATE`,
      [input.universityId, input.sequenceType, cleanPrefix, yearMonth],
    )) as SequenceLockRow[];

    const currentRow = rows[0];
    const previousNumber = Number(currentRow.last_number);
    const nextNumber = previousNumber + 1;

    await manager.query(
      `UPDATE \`${TABLE_NAMES.DOCUMENT_SEQUENCES}\`
       SET \`last_number\` = ?, \`updated_at\` = NOW(6)
       WHERE \`id\` = ?`,
      [nextNumber, currentRow.id],
    );

    await this.auditService.log(
      {
        universityId: input.universityId,
        userId: input.actorUserId,
        action: AuditAction.SEQUENCE_INCREMENT,
        tableName: TABLE_NAMES.DOCUMENT_SEQUENCES,
        recordId: currentRow.id,
        oldValues: { lastNumber: previousNumber },
        newValues: {
          lastNumber: nextNumber,
          sequenceType: input.sequenceType,
          prefix: cleanPrefix,
          yearMonth,
        },
      },
      manager,
    );

    const paddedSeq = String(nextNumber).padStart(3, '0');
    return `${cleanPrefix}-${yearMonth}-${paddedSeq}`;
  }

  private formatMonthYear(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = String(date.getFullYear() % 100).padStart(2, '0');
    return `${month}${year}`;
  }
}
