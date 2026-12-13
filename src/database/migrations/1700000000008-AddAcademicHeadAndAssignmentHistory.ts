import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { AccessScope, RoleCode } from '../../common/enums';

function toMysqlEnum(enumObj: Record<string, string>): string {
  const literals = Object.values(enumObj).map((value) => `'${value}'`);
  return `ENUM(${literals.join(', ')})`;
}

export class AddAcademicHeadAndAssignmentHistory1700000000008
  implements MigrationInterface
{
  name = 'AddAcademicHeadAndAssignmentHistory1700000000008';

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
      ALTER TABLE \`${TABLE_NAMES.USERS}\`
      MODIFY COLUMN \`access_scope\` ${toMysqlEnum(AccessScope)} NULL,
      ADD COLUMN \`assignment_effective_from\` DATETIME NULL AFTER \`permissions\`
    `);

    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.USERS}\`
      SET \`assignment_effective_from\` = \`created_at\`
      WHERE \`assignment_effective_from\` IS NULL
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.USER_ASSIGNMENT_HISTORY}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`user_id\` INT UNSIGNED NOT NULL,
        \`changed_by\` INT UNSIGNED NULL,
        \`old_role_id\` INT UNSIGNED NULL,
        \`new_role_id\` INT UNSIGNED NULL,
        \`old_role_code\` ${toMysqlEnum(RoleCode)} NULL,
        \`new_role_code\` ${toMysqlEnum(RoleCode)} NULL,
        \`old_access_scope\` ${toMysqlEnum(AccessScope)} NULL,
        \`new_access_scope\` ${toMysqlEnum(AccessScope)} NULL,
        \`old_institute_id\` INT UNSIGNED NULL,
        \`new_institute_id\` INT UNSIGNED NULL,
        \`old_department_id\` INT UNSIGNED NULL,
        \`new_department_id\` INT UNSIGNED NULL,
        \`old_office_id\` INT UNSIGNED NULL,
        \`new_office_id\` INT UNSIGNED NULL,
        \`old_permissions\` JSON NULL,
        \`new_permissions\` JSON NULL,
        \`effective_from\` DATETIME NOT NULL,
        \`reason\` VARCHAR(255) NULL,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_uah_university_id\` (\`university_id\`),
        INDEX \`IDX_uah_user_effective\` (\`university_id\`, \`user_id\`, \`effective_from\`),
        CONSTRAINT \`FK_uah_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_uah_user\` FOREIGN KEY (\`user_id\`)
          REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_uah_changed_by\` FOREIGN KEY (\`changed_by\`)
          REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      INSERT INTO \`${TABLE_NAMES.ROLES}\` (\`university_id\`, \`code\`, \`name\`, \`description\`, \`hierarchy_level\`, \`is_system\`)
      SELECT u.\`id\`, 'ACADEMIC_HEAD', 'Academic Head', 'Academic supervision across all active academic institutes and departments', 6, 1
      FROM \`${TABLE_NAMES.UNIVERSITIES}\` u
      WHERE NOT EXISTS (
        SELECT 1 FROM \`${TABLE_NAMES.ROLES}\` r
        WHERE r.\`university_id\` = u.\`id\` AND r.\`code\` = 'ACADEMIC_HEAD'
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS \`${TABLE_NAMES.USER_ASSIGNMENT_HISTORY}\`
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.USERS}\`
      DROP COLUMN \`assignment_effective_from\`,
      MODIFY COLUMN \`access_scope\` ENUM('ALL_UNIVERSITY', 'INSTITUTE', 'DEPARTMENT', 'OFFICE_BRANCH') NULL
    `);

    await queryRunner.query(`
      DELETE FROM \`${TABLE_NAMES.ROLES}\` WHERE \`code\` = 'ACADEMIC_HEAD'
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_HISTORY}\`
      MODIFY COLUMN \`from_role\` ENUM('ADMIN', 'FACULTY', 'HOD', 'HOI', 'RO_OFFICE', 'VICE_PRESIDENT') NULL,
      MODIFY COLUMN \`to_role\` ENUM('ADMIN', 'FACULTY', 'HOD', 'HOI', 'RO_OFFICE', 'VICE_PRESIDENT') NULL
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      MODIFY COLUMN \`current_step_role\` ENUM('ADMIN', 'FACULTY', 'HOD', 'HOI', 'RO_OFFICE', 'VICE_PRESIDENT') NULL
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.ROLES}\`
      MODIFY COLUMN \`code\` ENUM('ADMIN', 'FACULTY', 'HOD', 'HOI', 'RO_OFFICE', 'VICE_PRESIDENT') NOT NULL
    `);
  }
}
