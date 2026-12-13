import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export class AddCrossDeptAndDirectToRegistrarRouting1700000000015
  implements MigrationInterface
{
  name = 'AddCrossDeptAndDirectToRegistrarRouting1700000000015';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      ADD COLUMN \`target_unit_id\` INT UNSIGNED NULL AFTER \`department_id\`,
      ADD COLUMN \`co_initiator_user_id\` INT UNSIGNED NULL AFTER \`initiator_user_id\`,
      ADD COLUMN \`routing_mode\` ENUM('STANDARD', 'DIRECT_TO_REGISTRAR') NOT NULL DEFAULT 'STANDARD' AFTER \`co_initiator_user_id\`,
      ADD INDEX \`IDX_notesheets_target_unit\` (\`target_unit_id\`),
      ADD INDEX \`IDX_notesheets_co_initiator\` (\`co_initiator_user_id\`),
      ADD CONSTRAINT \`FK_notesheets_target_unit\` FOREIGN KEY (\`target_unit_id\`)
        REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE SET NULL,
      ADD CONSTRAINT \`FK_notesheets_co_initiator\` FOREIGN KEY (\`co_initiator_user_id\`)
        REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE SET NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      DROP FOREIGN KEY \`FK_notesheets_co_initiator\`,
      DROP FOREIGN KEY \`FK_notesheets_target_unit\`,
      DROP INDEX \`IDX_notesheets_co_initiator\`,
      DROP INDEX \`IDX_notesheets_target_unit\`,
      DROP COLUMN \`routing_mode\`,
      DROP COLUMN \`co_initiator_user_id\`,
      DROP COLUMN \`target_unit_id\`
    `);
  }
}
