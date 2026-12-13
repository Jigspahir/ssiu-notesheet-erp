import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export class AddProfileChangeRequests1700000000010
  implements MigrationInterface
{
  name = 'AddProfileChangeRequests1700000000010';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`user_id\` INT UNSIGNED NOT NULL,
        \`request_category\` ENUM('PERSONAL_DETAILS', 'ORGANIZATIONAL_UNIT', 'ROLE_SCOPE', 'CONTACT_INFO', 'OTHER') NOT NULL,
        \`requested_details\` TEXT NOT NULL,
        \`reason\` TEXT NOT NULL,
        \`status\` ENUM('PENDING', 'IN_REVIEW', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
        \`admin_notes\` VARCHAR(500) NULL,
        \`reviewed_by\` INT UNSIGNED NULL,
        \`reviewed_at\` DATETIME NULL,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_pcr_university_user\` (\`university_id\`, \`user_id\`, \`created_at\`),
        INDEX \`IDX_pcr_university_status\` (\`university_id\`, \`status\`, \`created_at\`),
        CONSTRAINT \`FK_pcr_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_pcr_user\` FOREIGN KEY (\`user_id\`)
          REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_pcr_reviewed_by\` FOREIGN KEY (\`reviewed_by\`)
          REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
    `);
  }
}
