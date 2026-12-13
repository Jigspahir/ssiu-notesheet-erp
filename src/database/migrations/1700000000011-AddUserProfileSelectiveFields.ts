import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export class AddUserProfileSelectiveFields1700000000011
  implements MigrationInterface
{
  name = 'AddUserProfileSelectiveFields1700000000011';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.USERS}\`
      ADD COLUMN \`mobile_number\` VARCHAR(30) NULL AFTER \`phone\`,
      ADD COLUMN \`photo_url\` VARCHAR(500) NULL AFTER \`mobile_number\`,
      ADD COLUMN \`enrollment_no\` VARCHAR(50) NULL AFTER \`photo_url\`,
      ADD COLUMN \`program\` VARCHAR(150) NULL AFTER \`enrollment_no\`,
      ADD COLUMN \`gender\` VARCHAR(30) NULL AFTER \`program\`,
      ADD COLUMN \`blood_group\` VARCHAR(15) NULL AFTER \`gender\`
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.USERS}\`
      DROP COLUMN \`blood_group\`,
      DROP COLUMN \`gender\`,
      DROP COLUMN \`program\`,
      DROP COLUMN \`enrollment_no\`,
      DROP COLUMN \`photo_url\`,
      DROP COLUMN \`mobile_number\`
    `);
  }
}
