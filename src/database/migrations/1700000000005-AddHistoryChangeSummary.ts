import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export class AddHistoryChangeSummary1700000000005
  implements MigrationInterface
{
  name = 'AddHistoryChangeSummary1700000000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_HISTORY}\`
      ADD COLUMN \`change_summary\` JSON NULL AFTER \`remarks\`
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_HISTORY}\`
      DROP COLUMN \`change_summary\`
    `);
  }
}
