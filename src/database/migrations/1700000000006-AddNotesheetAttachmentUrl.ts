import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export class AddNotesheetAttachmentUrl1700000000006
  implements MigrationInterface
{
  name = 'AddNotesheetAttachmentUrl1700000000006';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      ADD COLUMN \`attachment_url\` VARCHAR(1000) NULL AFTER \`routing_notes\`,
      ADD COLUMN \`attachment_title\` VARCHAR(255) NULL AFTER \`attachment_url\`
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      DROP COLUMN \`attachment_title\`,
      DROP COLUMN \`attachment_url\`
    `);
  }
}
