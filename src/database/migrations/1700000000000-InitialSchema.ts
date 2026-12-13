import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import {
  AttachmentCategory,
  AuditAction,
  BudgetStatus,
  DepartmentType,
  NotesheetAction,
  NotesheetPriority,
  NotesheetStatus,
  NotesheetType,
  NotesheetVisibility,
  RoleCode,
  SequenceType,
} from '../../common/enums';

function toMysqlEnum(enumObj: Record<string, string>): string {
  const literals = Object.values(enumObj).map((value) => `'${value}'`);
  return `ENUM(${literals.join(', ')})`;
}

export class InitialSchema1700000000000 implements MigrationInterface {
  name = 'InitialSchema1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.UNIVERSITIES}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`code\` VARCHAR(50) NOT NULL,
        \`name\` VARCHAR(255) NOT NULL,
        \`short_name\` VARCHAR(100) NULL,
        \`domain\` VARCHAR(255) NULL,
        \`address\` TEXT NULL,
        \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`UQ_universities_code\` (\`code\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.ROLES}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NULL,
        \`code\` ${toMysqlEnum(RoleCode)} NOT NULL,
        \`name\` VARCHAR(100) NOT NULL,
        \`description\` VARCHAR(255) NULL,
        \`hierarchy_level\` INT UNSIGNED NOT NULL DEFAULT 1,
        \`is_system\` TINYINT(1) NOT NULL DEFAULT 1,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_roles_university_id\` (\`university_id\`),
        UNIQUE INDEX \`UQ_roles_university_code\` (\`university_id\`, \`code\`),
        CONSTRAINT \`FK_roles_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.DEPARTMENTS}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`parent_id\` INT UNSIGNED NULL,
        \`code\` VARCHAR(50) NOT NULL,
        \`name\` VARCHAR(255) NOT NULL,
        \`type\` ${toMysqlEnum(DepartmentType)} NOT NULL DEFAULT '${DepartmentType.DEPARTMENT}',
        \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_departments_university_id\` (\`university_id\`),
        INDEX \`IDX_departments_parent_id\` (\`parent_id\`),
        UNIQUE INDEX \`UQ_departments_university_code\` (\`university_id\`, \`code\`),
        CONSTRAINT \`FK_departments_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_departments_parent\` FOREIGN KEY (\`parent_id\`)
          REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.COURSES}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`department_id\` INT UNSIGNED NOT NULL,
        \`code\` VARCHAR(50) NOT NULL,
        \`name\` VARCHAR(255) NOT NULL,
        \`duration_years\` TINYINT UNSIGNED NOT NULL DEFAULT 4,
        \`total_semesters\` TINYINT UNSIGNED NOT NULL DEFAULT 8,
        \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_courses_university_id\` (\`university_id\`),
        INDEX \`IDX_courses_department_id\` (\`department_id\`),
        UNIQUE INDEX \`UQ_courses_university_code\` (\`university_id\`, \`code\`),
        CONSTRAINT \`FK_courses_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_courses_department\` FOREIGN KEY (\`department_id\`)
          REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.SEMESTERS}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`course_id\` INT UNSIGNED NOT NULL,
        \`semester_number\` TINYINT UNSIGNED NOT NULL,
        \`name\` VARCHAR(100) NOT NULL,
        \`academic_year\` VARCHAR(20) NULL,
        \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_semesters_university_id\` (\`university_id\`),
        INDEX \`IDX_semesters_course_id\` (\`course_id\`),
        UNIQUE INDEX \`UQ_semesters_university_course_num\` (\`university_id\`, \`course_id\`, \`semester_number\`),
        CONSTRAINT \`FK_semesters_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_semesters_course\` FOREIGN KEY (\`course_id\`)
          REFERENCES \`${TABLE_NAMES.COURSES}\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.SUBJECTS}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`department_id\` INT UNSIGNED NOT NULL,
        \`course_id\` INT UNSIGNED NOT NULL,
        \`semester_id\` INT UNSIGNED NOT NULL,
        \`code\` VARCHAR(50) NOT NULL,
        \`name\` VARCHAR(255) NOT NULL,
        \`credits\` DECIMAL(4,1) NOT NULL DEFAULT 4.0,
        \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_subjects_university_id\` (\`university_id\`),
        INDEX \`IDX_subjects_department_id\` (\`department_id\`),
        INDEX \`IDX_subjects_course_id\` (\`course_id\`),
        INDEX \`IDX_subjects_semester_id\` (\`semester_id\`),
        UNIQUE INDEX \`UQ_subjects_university_code\` (\`university_id\`, \`code\`),
        CONSTRAINT \`FK_subjects_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_subjects_department\` FOREIGN KEY (\`department_id\`)
          REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_subjects_course\` FOREIGN KEY (\`course_id\`)
          REFERENCES \`${TABLE_NAMES.COURSES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_subjects_semester\` FOREIGN KEY (\`semester_id\`)
          REFERENCES \`${TABLE_NAMES.SEMESTERS}\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.USERS}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`role_id\` INT UNSIGNED NOT NULL,
        \`department_id\` INT UNSIGNED NULL,
        \`employee_code\` VARCHAR(50) NULL,
        \`full_name\` VARCHAR(150) NOT NULL,
        \`email\` VARCHAR(255) NOT NULL,
        \`password_hash\` VARCHAR(255) NOT NULL,
        \`designation\` VARCHAR(150) NULL,
        \`phone\` VARCHAR(30) NULL,
        \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
        \`last_login_at\` DATETIME NULL,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_users_university_id\` (\`university_id\`),
        INDEX \`IDX_users_role_id\` (\`role_id\`),
        INDEX \`IDX_users_department_id\` (\`department_id\`),
        UNIQUE INDEX \`UQ_users_university_email\` (\`university_id\`, \`email\`),
        UNIQUE INDEX \`UQ_users_university_employee_code\` (\`university_id\`, \`employee_code\`),
        CONSTRAINT \`FK_users_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_users_role\` FOREIGN KEY (\`role_id\`)
          REFERENCES \`${TABLE_NAMES.ROLES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_users_department\` FOREIGN KEY (\`department_id\`)
          REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.AUDIT_LOGS}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NULL,
        \`actor_user_id\` INT UNSIGNED NULL,
        \`entity_name\` VARCHAR(100) NOT NULL,
        \`entity_id\` VARCHAR(64) NOT NULL,
        \`action\` ${toMysqlEnum(AuditAction)} NOT NULL,
        \`old_values\` JSON NULL,
        \`new_values\` JSON NULL,
        \`ip_address\` VARCHAR(45) NULL,
        \`user_agent\` VARCHAR(500) NULL,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_audit_logs_university_id\` (\`university_id\`),
        INDEX \`IDX_audit_logs_actor_user_id\` (\`actor_user_id\`),
        INDEX \`IDX_audit_logs_entity_lookup\` (\`university_id\`, \`entity_name\`, \`entity_id\`),
        CONSTRAINT \`FK_audit_logs_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_audit_logs_actor\` FOREIGN KEY (\`actor_user_id\`)
          REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.NOTESHEETS}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`outward_number\` VARCHAR(120) NULL,
        \`inward_number\` VARCHAR(120) NULL,
        \`version\` INT UNSIGNED NOT NULL DEFAULT 1,
        \`institute_id\` INT UNSIGNED NULL,
        \`department_id\` INT UNSIGNED NOT NULL,
        \`notesheet_type\` ${toMysqlEnum(NotesheetType)} NOT NULL DEFAULT '${NotesheetType.ACADEMIC}',
        \`subject\` VARCHAR(500) NOT NULL,
        \`priority\` ${toMysqlEnum(NotesheetPriority)} NOT NULL DEFAULT '${NotesheetPriority.NORMAL}',
        \`visibility\` ${toMysqlEnum(NotesheetVisibility)} NOT NULL DEFAULT '${NotesheetVisibility.NORMAL}',
        \`required_by_date\` DATE NULL,
        \`workflow_due_date\` DATE NULL,
        \`reference_no\` VARCHAR(150) NULL,
        \`related_notesheet_id\` INT UNSIGNED NULL,
        \`description\` TEXT NOT NULL,
        \`detailed_justification\` LONGTEXT NOT NULL,
        \`requested_action\` VARCHAR(500) NULL,
        \`routing_notes\` TEXT NULL,
        \`has_financial_expenditure\` TINYINT(1) NOT NULL DEFAULT 0,
        \`requested_amount\` DECIMAL(14,2) NULL,
        \`sanctioned_amount\` DECIMAL(14,2) NULL,
        \`budget_head\` VARCHAR(150) NULL,
        \`expense_category\` VARCHAR(150) NULL,
        \`budget_status\` ${toMysqlEnum(BudgetStatus)} NOT NULL DEFAULT '${BudgetStatus.NOT_APPLICABLE}',
        \`status\` ${toMysqlEnum(NotesheetStatus)} NOT NULL DEFAULT '${NotesheetStatus.DRAFT}',
        \`current_step_role\` ${toMysqlEnum(RoleCode)} NULL,
        \`initiator_user_id\` INT UNSIGNED NOT NULL,
        \`verification_code\` VARCHAR(120) NULL,
        \`submitted_at\` DATETIME NULL,
        \`completed_at\` DATETIME NULL,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_notesheets_university_id\` (\`university_id\`),
        INDEX \`IDX_notesheets_institute_id\` (\`institute_id\`),
        INDEX \`IDX_notesheets_department_id\` (\`department_id\`),
        INDEX \`IDX_notesheets_related_id\` (\`related_notesheet_id\`),
        INDEX \`IDX_notesheets_status_step\` (\`university_id\`, \`status\`, \`current_step_role\`),
        INDEX \`IDX_notesheets_initiator\` (\`university_id\`, \`initiator_user_id\`),
        UNIQUE INDEX \`UQ_notesheets_university_outward\` (\`university_id\`, \`outward_number\`),
        UNIQUE INDEX \`UQ_notesheets_university_inward\` (\`university_id\`, \`inward_number\`),
        UNIQUE INDEX \`UQ_notesheets_university_verification\` (\`university_id\`, \`verification_code\`),
        CONSTRAINT \`FK_notesheets_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_notesheets_institute\` FOREIGN KEY (\`institute_id\`)
          REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_notesheets_department\` FOREIGN KEY (\`department_id\`)
          REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_notesheets_related\` FOREIGN KEY (\`related_notesheet_id\`)
          REFERENCES \`${TABLE_NAMES.NOTESHEETS}\` (\`id\`) ON DELETE SET NULL,
        CONSTRAINT \`FK_notesheets_initiator\` FOREIGN KEY (\`initiator_user_id\`)
          REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.NOTESHEET_ITEMS}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`notesheet_id\` INT UNSIGNED NOT NULL,
        \`sr_no\` INT UNSIGNED NOT NULL,
        \`item_description\` VARCHAR(500) NOT NULL,
        \`qty\` DECIMAL(12,2) NOT NULL,
        \`unit_label\` VARCHAR(50) NULL,
        \`unit_rate\` DECIMAL(14,2) NOT NULL,
        \`total_amount\` DECIMAL(14,2) NOT NULL,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_notesheet_items_university_id\` (\`university_id\`),
        INDEX \`IDX_notesheet_items_notesheet_id\` (\`notesheet_id\`),
        INDEX \`IDX_notesheet_items_lookup\` (\`university_id\`, \`notesheet_id\`, \`sr_no\`),
        CONSTRAINT \`FK_notesheet_items_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_notesheet_items_notesheet\` FOREIGN KEY (\`notesheet_id\`)
          REFERENCES \`${TABLE_NAMES.NOTESHEETS}\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.NOTESHEET_ATTACHMENTS}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`notesheet_id\` INT UNSIGNED NOT NULL,
        \`title\` VARCHAR(255) NOT NULL,
        \`file_name\` VARCHAR(255) NOT NULL,
        \`category\` ${toMysqlEnum(AttachmentCategory)} NOT NULL DEFAULT '${AttachmentCategory.SUPPORTING_DOCUMENT}',
        \`file_url\` VARCHAR(1000) NULL,
        \`storage_path\` VARCHAR(500) NULL,
        \`mime_type\` VARCHAR(150) NULL,
        \`file_size\` INT UNSIGNED NULL,
        \`uploaded_by\` INT UNSIGNED NOT NULL,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_notesheet_attachments_university_id\` (\`university_id\`),
        INDEX \`IDX_notesheet_attachments_notesheet_id\` (\`notesheet_id\`),
        INDEX \`IDX_notesheet_attachments_uploaded_by\` (\`uploaded_by\`),
        INDEX \`IDX_notesheet_attachments_lookup\` (\`university_id\`, \`notesheet_id\`),
        CONSTRAINT \`FK_notesheet_attachments_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_notesheet_attachments_notesheet\` FOREIGN KEY (\`notesheet_id\`)
          REFERENCES \`${TABLE_NAMES.NOTESHEETS}\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_notesheet_attachments_uploader\` FOREIGN KEY (\`uploaded_by\`)
          REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.NOTESHEET_HISTORY}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`notesheet_id\` INT UNSIGNED NOT NULL,
        \`action\` ${toMysqlEnum(NotesheetAction)} NOT NULL,
        \`from_role\` ${toMysqlEnum(RoleCode)} NULL,
        \`to_role\` ${toMysqlEnum(RoleCode)} NULL,
        \`version\` INT UNSIGNED NOT NULL DEFAULT 1,
        \`remarks\` TEXT NULL,
        \`signature_reference\` VARCHAR(120) NULL,
        \`acted_by\` INT UNSIGNED NOT NULL,
        \`acted_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_notesheet_history_university_id\` (\`university_id\`),
        INDEX \`IDX_notesheet_history_notesheet_id\` (\`notesheet_id\`),
        INDEX \`IDX_notesheet_history_acted_by\` (\`acted_by\`),
        INDEX \`IDX_notesheet_history_timeline\` (\`university_id\`, \`notesheet_id\`, \`acted_at\`),
        CONSTRAINT \`FK_notesheet_history_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT,
        CONSTRAINT \`FK_notesheet_history_notesheet\` FOREIGN KEY (\`notesheet_id\`)
          REFERENCES \`${TABLE_NAMES.NOTESHEETS}\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_notesheet_history_actor\` FOREIGN KEY (\`acted_by\`)
          REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE \`${TABLE_NAMES.DOCUMENT_SEQUENCES}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`sequence_type\` ${toMysqlEnum(SequenceType)} NOT NULL,
        \`prefix\` VARCHAR(80) NOT NULL,
        \`year_month\` VARCHAR(6) NOT NULL,
        \`last_number\` INT UNSIGNED NOT NULL DEFAULT 0,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_document_sequences_university_id\` (\`university_id\`),
        UNIQUE INDEX \`UQ_document_sequences_key\` (\`university_id\`, \`sequence_type\`, \`prefix\`, \`year_month\`),
        CONSTRAINT \`FK_document_sequences_university\` FOREIGN KEY (\`university_id\`)
          REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.DOCUMENT_SEQUENCES}\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.NOTESHEET_HISTORY}\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.NOTESHEET_ATTACHMENTS}\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.NOTESHEET_ITEMS}\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.NOTESHEETS}\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.AUDIT_LOGS}\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.USERS}\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.SUBJECTS}\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.SEMESTERS}\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.COURSES}\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.DEPARTMENTS}\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.ROLES}\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`${TABLE_NAMES.UNIVERSITIES}\``);
  }
}
