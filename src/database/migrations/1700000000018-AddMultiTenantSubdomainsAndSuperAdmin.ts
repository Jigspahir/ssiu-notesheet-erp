import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export class AddMultiTenantSubdomainsAndSuperAdmin1700000000018
  implements MigrationInterface
{
  name = 'AddMultiTenantSubdomainsAndSuperAdmin1700000000018';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn(TABLE_NAMES.UNIVERSITIES, 'slug'))) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.UNIVERSITIES}\`
        ADD COLUMN \`slug\` VARCHAR(80) NULL AFTER \`code\`
      `);
    }

    if (!(await queryRunner.hasColumn(TABLE_NAMES.UNIVERSITIES, 'logo_url'))) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.UNIVERSITIES}\`
        ADD COLUMN \`logo_url\` VARCHAR(500) NULL AFTER \`short_name\`
      `);
    }

    if (!(await queryRunner.hasColumn(TABLE_NAMES.UNIVERSITIES, 'tagline'))) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.UNIVERSITIES}\`
        ADD COLUMN \`tagline\` VARCHAR(255) NULL AFTER \`logo_url\`
      `);
    }

    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.UNIVERSITIES}\`
      SET \`slug\` = LOWER(REGEXP_REPLACE(TRIM(\`code\`), '[^A-Za-z0-9-]+', '-'))
      WHERE \`slug\` IS NULL OR TRIM(\`slug\`) = ''
    `);

    await queryRunner.query(`
      INSERT INTO \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`, \`code\`, \`slug\`, \`name\`, \`short_name\`, \`tagline\`, \`domain\`, \`is_active\`)
      SELECT 1, 'SSIU', 'ssiu', 'Swarrnim Startup & Innovation University', 'Swarrnim University', 'India''s First University for Startup', 'swarrnim.edu.in', 1
      WHERE NOT EXISTS (
        SELECT 1 FROM \`${TABLE_NAMES.UNIVERSITIES}\` WHERE \`slug\` = 'ssiu' OR \`code\` = 'SSIU' OR \`id\` = 1
      )
    `);

    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.UNIVERSITIES}\`
      SET \`slug\` = 'ssiu',
          \`tagline\` = COALESCE(\`tagline\`, 'India''s First University for Startup')
      WHERE \`code\` = 'SSIU' OR \`id\` = 1
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.UNIVERSITIES}\`
      MODIFY COLUMN \`slug\` VARCHAR(80) NOT NULL
    `);

    const slugIndexes = (await queryRunner.query(`
      SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = '${TABLE_NAMES.UNIVERSITIES}'
        AND INDEX_NAME = 'IDX_universities_slug'
    `)) as Array<{ INDEX_NAME: string }>;
    if (slugIndexes.length === 0) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.UNIVERSITIES}\`
        ADD UNIQUE INDEX \`IDX_universities_slug\` (\`slug\`)
      `);
    }

    if (!(await queryRunner.hasColumn(TABLE_NAMES.USERS, 'is_super_admin'))) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.USERS}\`
        ADD COLUMN \`is_super_admin\` TINYINT(1) NOT NULL DEFAULT 0 AFTER \`is_active\`
      `);
    }

    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.USERS}\` u
      INNER JOIN \`${TABLE_NAMES.ROLES}\` r ON r.\`id\` = u.\`role_id\`
      SET u.\`is_super_admin\` = 1
      WHERE r.\`code\` = 'ADMIN'
        AND LOWER(u.\`email\`) = 'admin@swarrnim.edu.in'
    `);

    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.NOTIFICATIONS}\`
      SET \`university_id\` = 1
      WHERE \`university_id\` IS NULL
    `);

    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.AUDIT_LOGS}\`
      SET \`university_id\` = 1
      WHERE \`university_id\` IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn(TABLE_NAMES.USERS, 'is_super_admin')) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.USERS}\`
        DROP COLUMN \`is_super_admin\`
      `);
    }

    const slugIndexes = (await queryRunner.query(`
      SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = '${TABLE_NAMES.UNIVERSITIES}'
        AND INDEX_NAME = 'IDX_universities_slug'
    `)) as Array<{ INDEX_NAME: string }>;
    if (slugIndexes.length > 0) {
      await queryRunner.query(`
        ALTER TABLE \`${TABLE_NAMES.UNIVERSITIES}\`
        DROP INDEX \`IDX_universities_slug\`
      `);
    }

    for (const col of ['tagline', 'logo_url', 'slug']) {
      if (await queryRunner.hasColumn(TABLE_NAMES.UNIVERSITIES, col)) {
        await queryRunner.query(`
          ALTER TABLE \`${TABLE_NAMES.UNIVERSITIES}\`
          DROP COLUMN \`${col}\`
        `);
      }
    }
  }
}
