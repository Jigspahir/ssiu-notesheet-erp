import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { NotesheetAction, RoleCode } from '../../common/enums';

function toMysqlEnum(enumObj: Record<string, string>): string {
  const literals = Object.values(enumObj).map((value) => `'${value}'`);
  return `ENUM(${literals.join(', ')})`;
}

export class AddFinancialPurposeAndPaymentTracking1700000000017
  implements MigrationInterface
{
  name = 'AddFinancialPurposeAndPaymentTracking1700000000017';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.ROLES}\`
      MODIFY COLUMN \`code\` ${toMysqlEnum(RoleCode)} NOT NULL
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      MODIFY COLUMN \`current_step_role\` ${toMysqlEnum(RoleCode)} NULL
    `);

    if (
      !(await queryRunner.hasColumn(TABLE_NAMES.NOTESHEETS, 'expense_purpose'))
    ) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
        ADD COLUMN \`expense_purpose\` VARCHAR(500) NULL AFTER \`expense_category\`
      `);
    }

    if (!(await queryRunner.hasColumn(TABLE_NAMES.NOTESHEETS, 'payee_name'))) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
        ADD COLUMN \`payee_name\` VARCHAR(200) NULL AFTER \`expense_purpose\`
      `);
    }

    if (
      !(await queryRunner.hasColumn(TABLE_NAMES.NOTESHEETS, 'payment_status'))
    ) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
        ADD COLUMN \`payment_status\` ENUM('NOT_APPLICABLE', 'PENDING_PAYMENT', 'PAID') NOT NULL DEFAULT 'NOT_APPLICABLE' AFTER \`budget_status\`
      `);
    }

    if (
      !(await queryRunner.hasColumn(TABLE_NAMES.NOTESHEETS, 'payment_reference'))
    ) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
        ADD COLUMN \`payment_reference\` VARCHAR(150) NULL AFTER \`payment_status\`
      `);
    }

    if (!(await queryRunner.hasColumn(TABLE_NAMES.NOTESHEETS, 'paid_at'))) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
        ADD COLUMN \`paid_at\` DATETIME NULL AFTER \`payment_reference\`
      `);
    }

    if (
      !(await queryRunner.hasColumn(TABLE_NAMES.NOTESHEETS, 'paid_by_user_id'))
    ) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
        ADD COLUMN \`paid_by_user_id\` INT UNSIGNED NULL AFTER \`paid_at\`
      `);
    }

    const existingIndexes = (await queryRunner.query(`
      SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = '${TABLE_NAMES.NOTESHEETS}'
        AND INDEX_NAME = 'IDX_notesheets_payment_status'
    `)) as Array<{ INDEX_NAME: string }>;
    if (existingIndexes.length === 0) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
        ADD INDEX \`IDX_notesheets_payment_status\` (\`payment_status\`)
      `);
    }

    const existingFks = (await queryRunner.query(`
      SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = '${TABLE_NAMES.NOTESHEETS}'
        AND CONSTRAINT_NAME = 'FK_notesheets_paid_by_user'
    `)) as Array<{ CONSTRAINT_NAME: string }>;
    if (existingFks.length === 0) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
        ADD CONSTRAINT \`FK_notesheets_paid_by_user\` FOREIGN KEY (\`paid_by_user_id\`)
          REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE SET NULL
      `);
    }

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_HISTORY}\`
      MODIFY COLUMN \`action\` ${toMysqlEnum(NotesheetAction)} NOT NULL,
      MODIFY COLUMN \`from_role\` ${toMysqlEnum(RoleCode)} NULL,
      MODIFY COLUMN \`to_role\` ${toMysqlEnum(RoleCode)} NULL
    `);

    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.NOTESHEETS}\`
      SET \`payment_status\` = 'PENDING_PAYMENT'
      WHERE \`status\` = 'APPROVED'
        AND \`has_financial_expenditure\` = 1
        AND \`payment_status\` = 'NOT_APPLICABLE'
    `);

    await queryRunner.query(`
      INSERT INTO \`${TABLE_NAMES.ROLES}\` (\`university_id\`, \`code\`, \`name\`, \`description\`, \`hierarchy_level\`, \`is_system\`)
      SELECT u.\`id\`, 'ACCOUNTS', 'Accounts Department', 'Financial verification and payment disbursement across approved notesheets', 7, 1
      FROM \`${TABLE_NAMES.UNIVERSITIES}\` u
      WHERE NOT EXISTS (
        SELECT 1 FROM \`${TABLE_NAMES.ROLES}\` r
        WHERE r.\`university_id\` = u.\`id\` AND r.\`code\` = 'ACCOUNTS'
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM \`${TABLE_NAMES.ROLES}\` WHERE \`code\` = 'ACCOUNTS'
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      DROP FOREIGN KEY \`FK_notesheets_paid_by_user\`,
      DROP INDEX \`IDX_notesheets_payment_status\`,
      DROP COLUMN \`paid_by_user_id\`,
      DROP COLUMN \`paid_at\`,
      DROP COLUMN \`payment_reference\`,
      DROP COLUMN \`payment_status\`,
      DROP COLUMN \`payee_name\`,
      DROP COLUMN \`expense_purpose\`
    `);
  }
}
