import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

interface IndexSpec {
  table: string;
  name: string;
  columns: string[];
}

const CREATED_AT_INDEXES: readonly IndexSpec[] = [
  {
    table: TABLE_NAMES.NOTESHEETS,
    name: 'IDX_notesheets_univ_status_created',
    columns: ['university_id', 'status', 'created_at'],
  },
  {
    table: TABLE_NAMES.USERS,
    name: 'IDX_users_univ_active_created',
    columns: ['university_id', 'is_active', 'created_at'],
  },
];

export class AddCreatedAtFilterIndexes1700000000021 implements MigrationInterface {
  name = 'AddCreatedAtFilterIndexes1700000000021';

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
    for (const spec of CREATED_AT_INDEXES) {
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
    for (const spec of [...CREATED_AT_INDEXES].reverse()) {
      if (!(await this.indexExists(queryRunner, spec.table, spec.name))) {
        continue;
      }
      await queryRunner.query(
        `ALTER TABLE \`${spec.table}\` DROP INDEX \`${spec.name}\``,
      );
    }
  }
}
