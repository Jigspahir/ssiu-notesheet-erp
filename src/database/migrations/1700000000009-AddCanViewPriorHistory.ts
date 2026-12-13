import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export class AddCanViewPriorHistory1700000000009 implements MigrationInterface {
  name = 'AddCanViewPriorHistory1700000000009';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.USERS}\`
      ADD COLUMN \`can_view_prior_history\` TINYINT(1) NOT NULL DEFAULT 0 AFTER \`assignment_effective_from\`
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.USERS}\`
      DROP COLUMN \`can_view_prior_history\`
    `);
  }
}
