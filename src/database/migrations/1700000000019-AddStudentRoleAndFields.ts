import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { RoleCode } from '../../common/enums';

function toMysqlEnum(enumObj: Record<string, string>): string {
  const literals = Object.values(enumObj).map((value) => `'${value}'`);
  return `ENUM(${literals.join(', ')})`;
}

export class AddStudentRoleAndFields1700000000019
  implements MigrationInterface
{
  name = 'AddStudentRoleAndFields1700000000019';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.ROLES}\`
      MODIFY COLUMN \`code\` ${toMysqlEnum(RoleCode)} NOT NULL
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      MODIFY COLUMN \`current_step_role\` ${toMysqlEnum(RoleCode)} NULL
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_HISTORY}\`
      MODIFY COLUMN \`from_role\` ${toMysqlEnum(RoleCode)} NULL,
      MODIFY COLUMN \`to_role\` ${toMysqlEnum(RoleCode)} NULL
    `);

    await queryRunner.query(`
      INSERT INTO \`${TABLE_NAMES.ROLES}\` (\`university_id\`, \`code\`, \`name\`, \`description\`, \`hierarchy_level\`, \`is_system\`)
      SELECT u.\`id\`, 'STUDENT', 'Student', 'Student portal access for academic profile and assigned mentor summary', 8, 1
      FROM \`${TABLE_NAMES.UNIVERSITIES}\` u
      WHERE NOT EXISTS (
        SELECT 1 FROM \`${TABLE_NAMES.ROLES}\` r
        WHERE r.\`university_id\` = u.\`id\` AND r.\`code\` = 'STUDENT'
      )
    `);

    if (!(await queryRunner.hasColumn(TABLE_NAMES.USERS, 'enrollment_no'))) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.USERS}\`
        ADD COLUMN \`enrollment_no\` VARCHAR(50) NULL AFTER \`employee_code\`
      `);
    }

    if (!(await queryRunner.hasColumn(TABLE_NAMES.USERS, 'semester'))) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.USERS}\`
        ADD COLUMN \`semester\` SMALLINT UNSIGNED NULL AFTER \`enrollment_no\`
      `);
    }

    if (!(await queryRunner.hasColumn(TABLE_NAMES.USERS, 'batch_year'))) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.USERS}\`
        ADD COLUMN \`batch_year\` VARCHAR(20) NULL AFTER \`semester\`
      `);
    }

    if (!(await queryRunner.hasColumn(TABLE_NAMES.USERS, 'counselor_id'))) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.USERS}\`
        ADD COLUMN \`counselor_id\` INT UNSIGNED NULL AFTER \`batch_year\`
      `);
    }

    // Normalize blank enrollment numbers before creating unique constraint
    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.USERS}\`
      SET \`enrollment_no\` = NULL
      WHERE \`enrollment_no\` IS NOT NULL AND TRIM(\`enrollment_no\`) = ''
    `);

    const enrollmentIndexes = (await queryRunner.query(`
      SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = '${TABLE_NAMES.USERS}'
        AND INDEX_NAME = 'IDX_users_university_enrollment_no'
    `)) as Array<{ INDEX_NAME: string }>;
    if (enrollmentIndexes.length === 0) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.USERS}\`
        ADD UNIQUE INDEX \`IDX_users_university_enrollment_no\` (\`university_id\`, \`enrollment_no\`)
      `);
    }

    const counselorIndexes = (await queryRunner.query(`
      SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = '${TABLE_NAMES.USERS}'
        AND INDEX_NAME = 'IDX_users_counselor_id'
    `)) as Array<{ INDEX_NAME: string }>;
    if (counselorIndexes.length === 0) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.USERS}\`
        ADD INDEX \`IDX_users_counselor_id\` (\`counselor_id\`)
      `);
    }

    const counselorFks = (await queryRunner.query(`
      SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = '${TABLE_NAMES.USERS}'
        AND CONSTRAINT_NAME = 'FK_users_counselor'
    `)) as Array<{ CONSTRAINT_NAME: string }>;
    if (counselorFks.length === 0) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.USERS}\`
        ADD CONSTRAINT \`FK_users_counselor\` FOREIGN KEY (\`counselor_id\`)
          REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE SET NULL
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM \`${TABLE_NAMES.ROLES}\` WHERE \`code\` = 'STUDENT'
    `);
  }
}
