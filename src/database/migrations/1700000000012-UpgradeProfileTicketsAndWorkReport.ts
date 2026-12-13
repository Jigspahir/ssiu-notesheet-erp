import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export class UpgradeProfileTicketsAndWorkReport1700000000012
  implements MigrationInterface
{
  name = 'UpgradeProfileTicketsAndWorkReport1700000000012';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.DOCUMENT_SEQUENCES}\`
      MODIFY COLUMN \`sequence_type\` ENUM('OUTWARD', 'INWARD', 'TICKET') NOT NULL
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      ADD COLUMN \`ticket_code\` VARCHAR(32) NULL AFTER \`university_id\`,
      ADD COLUMN \`assigned_to_user_id\` INT UNSIGNED NULL AFTER \`status\`,
      ADD COLUMN \`resolution_note\` VARCHAR(500) NULL AFTER \`assigned_to_user_id\`,
      ADD COLUMN \`assigned_at\` DATETIME NULL AFTER \`reviewed_by\`,
      ADD COLUMN \`resolved_at\` DATETIME NULL AFTER \`assigned_at\`
    `);

    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      SET \`ticket_code\` = CONCAT('TKT-', YEAR(\`created_at\`), '-', LPAD(\`id\`, 4, '0')),
          \`resolution_note\` = \`admin_notes\`
      WHERE \`ticket_code\` IS NULL
    `);

    // Allow legacy values alongside new enum values during conversion
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      MODIFY COLUMN \`status\` ENUM('PENDING', 'IN_REVIEW', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'OPEN'
    `);

    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      SET \`status\` = CASE
        WHEN \`status\` = 'PENDING' THEN 'OPEN'
        WHEN \`status\` = 'IN_REVIEW' THEN 'IN_PROGRESS'
        ELSE \`status\`
      END
    `);

    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      SET \`resolved_at\` = \`reviewed_at\`
      WHERE \`status\` IN ('RESOLVED', 'REJECTED') AND \`resolved_at\` IS NULL AND \`reviewed_at\` IS NOT NULL
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      MODIFY COLUMN \`ticket_code\` VARCHAR(32) NOT NULL,
      MODIFY COLUMN \`status\` ENUM('OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'OPEN',
      ADD UNIQUE INDEX \`UQ_pcr_university_ticket_code\` (\`university_id\`, \`ticket_code\`),
      ADD INDEX \`IDX_pcr_university_assignee_status\` (\`university_id\`, \`assigned_to_user_id\`, \`status\`),
      ADD CONSTRAINT \`FK_pcr_assigned_to\` FOREIGN KEY (\`assigned_to_user_id\`)
        REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE SET NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      DROP FOREIGN KEY \`FK_pcr_assigned_to\`,
      DROP INDEX \`IDX_pcr_university_assignee_status\`,
      DROP INDEX \`UQ_pcr_university_ticket_code\`
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      MODIFY COLUMN \`status\` ENUM('PENDING', 'IN_REVIEW', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'PENDING'
    `);

    await queryRunner.query(`
      UPDATE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      SET \`status\` = CASE
        WHEN \`status\` = 'OPEN' THEN 'PENDING'
        WHEN \`status\` = 'IN_PROGRESS' THEN 'IN_REVIEW'
        ELSE \`status\`
      END
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
      MODIFY COLUMN \`status\` ENUM('PENDING', 'IN_REVIEW', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
      DROP COLUMN \`resolved_at\`,
      DROP COLUMN \`assigned_at\`,
      DROP COLUMN \`resolution_note\`,
      DROP COLUMN \`assigned_to_user_id\`,
      DROP COLUMN \`ticket_code\`
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.DOCUMENT_SEQUENCES}\`
      MODIFY COLUMN \`sequence_type\` ENUM('OUTWARD', 'INWARD') NOT NULL
    `);
  }
}
