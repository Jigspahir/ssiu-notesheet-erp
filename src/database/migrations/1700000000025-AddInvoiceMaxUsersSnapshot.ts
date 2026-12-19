import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export class AddInvoiceMaxUsersSnapshot1700000000025
  implements MigrationInterface
{
  name = 'AddInvoiceMaxUsersSnapshot1700000000025';

  private async columnExists(
    queryRunner: QueryRunner,
    table: string,
    column: string,
  ): Promise<boolean> {
    const rows = (await queryRunner.query(
      `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = ?
         AND COLUMN_NAME = ?
       LIMIT 1`,
      [table, column],
    )) as Array<Record<string, unknown>>;
    return rows.length > 0;
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (
      !(await this.columnExists(
        queryRunner,
        TABLE_NAMES.SAAS_INVOICES,
        'max_users',
      ))
    ) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.SAAS_INVOICES}\`
        ADD COLUMN \`max_users\` INT UNSIGNED NULL AFTER \`plan_name\`
      `);
    }

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.SAAS_INVOICES}\`
      MODIFY COLUMN \`billing_cycle\` VARCHAR(30) NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (
      await this.columnExists(
        queryRunner,
        TABLE_NAMES.SAAS_INVOICES,
        'max_users',
      )
    ) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.SAAS_INVOICES}\`
        DROP COLUMN \`max_users\`
      `);
    }
  }
}
