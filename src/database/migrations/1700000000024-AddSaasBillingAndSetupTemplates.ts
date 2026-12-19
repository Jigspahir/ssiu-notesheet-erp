import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { RoleCode } from '../../common/enums';

export class AddSaasBillingAndSetupTemplates1700000000024
  implements MigrationInterface
{
  name = 'AddSaasBillingAndSetupTemplates1700000000024';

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
    const subscriptionCols: Array<{ name: string; ddl: string }> = [
      {
        name: 'plan_name',
        ddl: "ADD COLUMN `plan_name` VARCHAR(30) NOT NULL DEFAULT 'TRIAL'",
      },
      {
        name: 'max_users',
        ddl: 'ADD COLUMN `max_users` INT UNSIGNED NOT NULL DEFAULT 100',
      },
      {
        name: 'billing_cycle',
        ddl: "ADD COLUMN `billing_cycle` VARCHAR(20) NOT NULL DEFAULT 'ANNUAL'",
      },
      {
        name: 'annual_amount',
        ddl: 'ADD COLUMN `annual_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00',
      },
      {
        name: 'subscription_start_date',
        ddl: 'ADD COLUMN `subscription_start_date` DATE NULL',
      },
      {
        name: 'subscription_end_date',
        ddl: 'ADD COLUMN `subscription_end_date` DATE NULL',
      },
      {
        name: 'payment_status',
        ddl: "ADD COLUMN `payment_status` VARCHAR(20) NOT NULL DEFAULT 'TRIAL'",
      },
      {
        name: 'auto_suspend_on_expiry',
        ddl: 'ADD COLUMN `auto_suspend_on_expiry` TINYINT(1) NOT NULL DEFAULT 0',
      },
    ];

    for (const col of subscriptionCols) {
      if (!(await this.columnExists(queryRunner, TABLE_NAMES.UNIVERSITIES, col.name))) {
        await queryRunner.query(
          `ALTER TABLE \`${TABLE_NAMES.UNIVERSITIES}\` ${col.ddl}`,
        );
      }
    }

    // Preserve active ENTERPRISE quota for existing Swarrnim (ssiu) root tenant
    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.UNIVERSITIES}\`
      SET \`plan_name\` = 'ENTERPRISE',
          \`max_users\` = 1000,
          \`billing_cycle\` = 'ANNUAL',
          \`payment_status\` = 'PAID',
          \`auto_suspend_on_expiry\` = 0
      WHERE \`slug\` = 'ssiu'
        AND \`plan_name\` = 'TRIAL'
    `);

    const enumList = Object.values(RoleCode)
      .map((v) => `'${v}'`)
      .join(', ');
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.ROLES}\`
      MODIFY COLUMN \`code\` ENUM(${enumList}) NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      MODIFY COLUMN \`current_step_role\` ENUM(${enumList}) NULL
    `);
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_HISTORY}\`
      MODIFY COLUMN \`from_role\` ENUM(${enumList}) NULL,
      MODIFY COLUMN \`to_role\` ENUM(${enumList}) NULL
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.SAAS_INVOICES}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`invoice_number\` VARCHAR(64) NOT NULL,
        \`plan_name\` VARCHAR(30) NOT NULL,
        \`billing_cycle\` VARCHAR(20) NOT NULL,
        \`amount\` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        \`payment_status\` VARCHAR(20) NOT NULL DEFAULT 'PAID',
        \`payment_method\` VARCHAR(60) NULL,
        \`transaction_reference\` VARCHAR(150) NULL,
        \`paid_at\` DATETIME NULL,
        \`period_start\` DATE NULL,
        \`period_end\` DATE NULL,
        \`notes\` VARCHAR(500) NULL,
        \`recorded_by_user_id\` INT UNSIGNED NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`IDX_saas_invoices_number\` (\`invoice_number\`),
        KEY \`IDX_saas_invoices_univ_created\` (\`university_id\`, \`created_at\`),
        CONSTRAINT \`FK_saas_invoices_university\`
          FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`)
          ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.NOTESHEET_CATEGORIES}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`code\` VARCHAR(60) NOT NULL,
        \`name\` VARCHAR(150) NOT NULL,
        \`description\` VARCHAR(500) NULL,
        \`notesheet_type\` VARCHAR(50) NOT NULL DEFAULT 'GENERAL',
        \`sort_order\` INT UNSIGNED NOT NULL DEFAULT 0,
        \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`IDX_ns_categories_univ_code\` (\`university_id\`, \`code\`),
        KEY \`IDX_ns_categories_univ_active\` (\`university_id\`, \`is_active\`, \`sort_order\`),
        CONSTRAINT \`FK_ns_categories_university\`
          FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`)
          ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.NOTESHEET_CATEGORIES}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.SAAS_INVOICES}\``,
    );
  }
}
