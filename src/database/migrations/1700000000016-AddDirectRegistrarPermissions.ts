import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export class AddDirectRegistrarPermissions1700000000016
  implements MigrationInterface
{
  name = 'AddDirectRegistrarPermissions1700000000016';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.USERS}\`
      ADD COLUMN \`can_route_direct_registrar\` TINYINT(1) NOT NULL DEFAULT 0 AFTER \`can_view_prior_history\`
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.DEPARTMENTS}\`
      ADD COLUMN \`allow_direct_registrar\` TINYINT(1) NOT NULL DEFAULT 0 AFTER \`is_active\`
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.DEPARTMENTS}\`
      DROP COLUMN \`allow_direct_registrar\`
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.USERS}\`
      DROP COLUMN \`can_route_direct_registrar\`
    `);
  }
}
