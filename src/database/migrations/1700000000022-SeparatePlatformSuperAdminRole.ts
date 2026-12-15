import * as bcrypt from 'bcrypt';
import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { RoleCode } from '../../common/enums';

function toMysqlEnum(enumObj: Record<string, string>): string {
  const literals = Object.values(enumObj).map((value) => `'${value}'`);
  return `ENUM(${literals.join(', ')})`;
}

export class SeparatePlatformSuperAdminRole1700000000022
  implements MigrationInterface
{
  name = 'SeparatePlatformSuperAdminRole1700000000022';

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
      SELECT u.\`id\`, 'SUPER_ADMIN', 'Platform Super Admin', 'Jay Murlidhar Group SaaS owner managing all onboarded university portals', 100, 1
      FROM \`${TABLE_NAMES.UNIVERSITIES}\` u
      WHERE u.\`slug\` = 'ssiu'
        AND NOT EXISTS (
          SELECT 1 FROM \`${TABLE_NAMES.ROLES}\` r
          WHERE r.\`university_id\` = u.\`id\` AND r.\`code\` = 'SUPER_ADMIN'
        )
    `);

    // Separate university-level ADMIN (e.g. admin@swarrnim.edu.in) from platform SaaS owner
    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.USERS}\` u
      INNER JOIN \`${TABLE_NAMES.ROLES}\` r ON r.\`id\` = u.\`role_id\`
      SET u.\`is_super_admin\` = 0
      WHERE r.\`code\` = 'ADMIN' AND u.\`is_super_admin\` = 1
    `);

    const existingSuperAdmins = (await queryRunner.query(`
      SELECT u.\`id\`
      FROM \`${TABLE_NAMES.USERS}\` u
      INNER JOIN \`${TABLE_NAMES.ROLES}\` r ON r.\`id\` = u.\`role_id\`
      WHERE r.\`code\` = 'SUPER_ADMIN' AND u.\`deleted_at\` IS NULL
      LIMIT 1
    `)) as Array<{ id: number }>;

    if (existingSuperAdmins.length === 0) {
      const superEmail = (
        process.env.SUPER_ADMIN_EMAIL ?? 'superadmin@jaymurlidhargroup.co.in'
      )
        .trim()
        .toLowerCase();
      const superPassword =
        process.env.SUPER_ADMIN_PASSWORD ?? 'SuperAdmin@2026';
      const passwordHash = await bcrypt.hash(superPassword, 10);

      await queryRunner.query(
        `
        INSERT INTO \`${TABLE_NAMES.USERS}\` (
          \`university_id\`, \`role_id\`, \`access_scope\`,
          \`employee_code\`, \`full_name\`, \`email\`, \`password_hash\`,
          \`designation\`, \`is_active\`, \`is_super_admin\`
        )
        SELECT
          u.\`id\`, r.\`id\`, 'ALL_UNIVERSITY',
          'JMG-SADM-001', 'Jay Murlidhar Group Super Admin', ?, ?,
          'Platform SaaS Owner', 1, 1
        FROM \`${TABLE_NAMES.UNIVERSITIES}\` u
        INNER JOIN \`${TABLE_NAMES.ROLES}\` r
          ON r.\`university_id\` = u.\`id\` AND r.\`code\` = 'SUPER_ADMIN'
        WHERE u.\`slug\` = 'ssiu'
          AND NOT EXISTS (
            SELECT 1 FROM \`${TABLE_NAMES.USERS}\` existing
            WHERE LOWER(existing.\`email\`) = LOWER(?)
          )
        LIMIT 1
      `,
        [superEmail, passwordHash, superEmail],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.USERS}\` u
      INNER JOIN \`${TABLE_NAMES.ROLES}\` r ON r.\`id\` = u.\`role_id\`
      SET u.\`is_super_admin\` = 1
      WHERE r.\`code\` = 'ADMIN'
        AND LOWER(u.\`email\`) = 'admin@swarrnim.edu.in'
    `);
  }
}
