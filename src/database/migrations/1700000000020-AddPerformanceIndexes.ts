import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

interface IndexSpec {
  table: string;
  name: string;
  columns: string[];
}

const PERFORMANCE_INDEXES: readonly IndexSpec[] = [
  // Notesheets list ordering, department/institute filtering, and workflow inbox queries
  {
    table: TABLE_NAMES.NOTESHEETS,
    name: 'IDX_notesheets_univ_updated',
    columns: ['university_id', 'updated_at'],
  },
  {
    table: TABLE_NAMES.NOTESHEETS,
    name: 'IDX_notesheets_univ_dept_updated',
    columns: ['university_id', 'department_id', 'updated_at'],
  },
  {
    table: TABLE_NAMES.NOTESHEETS,
    name: 'IDX_notesheets_univ_inst_updated',
    columns: ['university_id', 'institute_id', 'updated_at'],
  },
  {
    table: TABLE_NAMES.NOTESHEETS,
    name: 'IDX_notesheets_univ_step_status',
    columns: ['university_id', 'current_step_role', 'status', 'updated_at'],
  },
  // Notesheet history timeline, admin reports, and effective_from EXISTS subqueries
  {
    table: TABLE_NAMES.NOTESHEET_HISTORY,
    name: 'IDX_notesheet_history_univ_acted_at',
    columns: ['university_id', 'acted_at'],
  },
  {
    table: TABLE_NAMES.NOTESHEET_HISTORY,
    name: 'IDX_notesheet_history_notesheet_acted',
    columns: ['notesheet_id', 'acted_at'],
  },
  {
    table: TABLE_NAMES.NOTESHEET_HISTORY,
    name: 'IDX_notesheet_history_univ_actor_acted',
    columns: ['university_id', 'acted_by', 'acted_at'],
  },
  // Audit log chronological sorting, login counts, and actor-filtered activity reports
  {
    table: TABLE_NAMES.AUDIT_LOGS,
    name: 'IDX_audit_logs_univ_created',
    columns: ['university_id', 'created_at'],
  },
  {
    table: TABLE_NAMES.AUDIT_LOGS,
    name: 'IDX_audit_logs_univ_action_created',
    columns: ['university_id', 'action', 'created_at'],
  },
  {
    table: TABLE_NAMES.AUDIT_LOGS,
    name: 'IDX_audit_logs_univ_actor_action_created',
    columns: ['university_id', 'actor_user_id', 'action', 'created_at'],
  },
  // User / Student directory & step recipient lookups
  {
    table: TABLE_NAMES.USERS,
    name: 'IDX_users_univ_role_active',
    columns: ['university_id', 'role_id', 'is_active'],
  },
  // Active organizational units grouped by type
  {
    table: TABLE_NAMES.DEPARTMENTS,
    name: 'IDX_departments_univ_active_type',
    columns: ['university_id', 'is_active', 'type'],
  },
];

export class AddPerformanceIndexes1700000000020 implements MigrationInterface {
  name = 'AddPerformanceIndexes1700000000020';

  private async indexExists(
    queryRunner: QueryRunner,
    table: string,
    indexName: string,
  ): Promise<boolean> {
    const rows = (await queryRunner.query(
      `SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = ?
         AND INDEX_NAME = ?
       LIMIT 1`,
      [table, indexName],
    )) as Array<Record<string, unknown>>;
    return rows.length > 0;
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const spec of PERFORMANCE_INDEXES) {
      if (await this.indexExists(queryRunner, spec.table, spec.name)) {
        continue;
      }
      const colsSql = spec.columns.map((col) => `\`${col}\``).join(', ');
      await queryRunner.query(
        `ALTER TABLE \`${spec.table}\` ADD INDEX \`${spec.name}\` (${colsSql})`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const spec of [...PERFORMANCE_INDEXES].reverse()) {
      if (!(await this.indexExists(queryRunner, spec.table, spec.name))) {
        continue;
      }
      await queryRunner.query(
        `ALTER TABLE \`${spec.table}\` DROP INDEX \`${spec.name}\``,
      );
    }
  }
}
