import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export class MakeProfileTicketCategoryFlexible1700000000013
  implements MigrationInterface
{
  name = 'MakeProfileTicketCategoryFlexible1700000000013';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`ticket_code\` VARCHAR(32) NOT NULL,
        \`user_id\` INT UNSIGNED NOT NULL,
        \`request_category\` VARCHAR(100) NOT NULL DEFAULT 'OTHER',
        \`requested_details\` TEXT NULL,
        \`reason\` TEXT NULL,
        \`status\` ENUM('OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'OPEN',
        \`assigned_to_user_id\` INT UNSIGNED NULL,
        \`resolution_note\` VARCHAR(500) NULL,
        \`admin_notes\` VARCHAR(500) NULL,
        \`reviewed_by\` INT UNSIGNED NULL,
        \`assigned_at\` DATETIME NULL,
        \`resolved_at\` DATETIME NULL,
        \`reviewed_at\` DATETIME NULL,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_pcr_university_ticket_code\` (\`university_id\`, \`ticket_code\`),
        KEY \`IDX_pcr_university_user\` (\`university_id\`, \`user_id\`, \`created_at\`),
        KEY \`IDX_pcr_university_status\` (\`university_id\`, \`status\`, \`created_at\`),
        KEY \`IDX_pcr_university_assignee_status\` (\`university_id\`, \`assigned_to_user_id\`, \`status\`),
        CONSTRAINT \`FK_pcr_university\` FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_pcr_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_pcr_reviewed_by\` FOREIGN KEY (\`reviewed_by\`) REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`FK_pcr_assigned_to\` FOREIGN KEY (\`assigned_to_user_id\`) REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      MODIFY COLUMN \`request_category\` VARCHAR(100) NOT NULL DEFAULT 'OTHER',
      MODIFY COLUMN \`requested_details\` TEXT NULL,
      MODIFY COLUMN \`reason\` TEXT NULL
    `);

    // Synchronize TICKET sequence counter per university/year with existing ticket_code rows
    await queryRunner.query(`
      INSERT INTO \`${TABLE_NAMES.DOCUMENT_SEQUENCES}\`
        (\`university_id\`, \`sequence_type\`, \`prefix\`, \`year_month\`, \`last_number\`)
      SELECT
        \`university_id\`,
        'TICKET',
        'TKT',
        CAST(YEAR(NOW()) AS CHAR),
        COALESCE(MAX(CAST(SUBSTRING_INDEX(\`ticket_code\`, '-', -1) AS UNSIGNED)), 0)
      FROM \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      WHERE \`ticket_code\` LIKE CONCAT('TKT-', YEAR(NOW()), '-%')
      GROUP BY \`university_id\`
      ON DUPLICATE KEY UPDATE
        \`last_number\` = GREATEST(\`last_number\`, VALUES(\`last_number\`))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      SET \`requested_details\` = COALESCE(\`requested_details\`, ''),
          \`reason\` = COALESCE(\`reason\`, ''),
          \`request_category\` = CASE
            WHEN \`request_category\` IN ('PERSONAL_DETAILS', 'ORGANIZATIONAL_UNIT', 'ROLE_SCOPE', 'CONTACT_INFO', 'OTHER')
              THEN \`request_category\`
            ELSE 'OTHER'
          END
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      MODIFY COLUMN \`request_category\` ENUM('PERSONAL_DETAILS', 'ORGANIZATIONAL_UNIT', 'ROLE_SCOPE', 'CONTACT_INFO', 'OTHER') NOT NULL,
      MODIFY COLUMN \`requested_details\` TEXT NOT NULL,
      MODIFY COLUMN \`reason\` TEXT NOT NULL
    `);
  }
}
