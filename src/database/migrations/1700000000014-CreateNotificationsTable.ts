import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export class CreateNotificationsTable1700000000014
  implements MigrationInterface
{
  name = 'CreateNotificationsTable1700000000014';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.NOTIFICATIONS}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NULL,
        \`user_id\` INT UNSIGNED NOT NULL,
        \`type\` VARCHAR(64) NOT NULL,
        \`title\` VARCHAR(180) NOT NULL,
        \`message\` VARCHAR(600) NOT NULL,
        \`target_url\` VARCHAR(255) NULL,
        \`is_read\` TINYINT(1) NOT NULL DEFAULT 0,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        KEY \`IDX_notifications_user_read_created\` (\`user_id\`, \`is_read\`, \`created_at\`),
        KEY \`IDX_notifications_user_created\` (\`user_id\`, \`created_at\`),
        KEY \`IDX_notifications_university_id\` (\`university_id\`),
        CONSTRAINT \`FK_notifications_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_notifications_user\` FOREIGN KEY (\`user_id\`)
          REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS \`${TABLE_NAMES.NOTIFICATIONS}\`
    `);
  }
}
