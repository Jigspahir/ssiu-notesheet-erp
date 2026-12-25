import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export const ACADEMIC_MODULE_DDL: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.ACADEMIC_BATCHES}\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    \`deleted_at\` DATETIME(6) NULL,
    \`university_id\` INT UNSIGNED NOT NULL,
    \`department_id\` INT UNSIGNED NOT NULL,
    \`institute_id\` INT UNSIGNED NULL,
    \`code\` VARCHAR(60) NOT NULL,
    \`name\` VARCHAR(150) NOT NULL,
    \`program_name\` VARCHAR(120) NULL,
    \`batch_year\` VARCHAR(30) NULL,
    \`semester\` SMALLINT UNSIGNED NULL,
    \`division\` VARCHAR(30) NULL,
    \`academic_year\` VARCHAR(30) NULL,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`is_deleted\` TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (\`id\`),
    KEY \`IDX_acad_batches_univ_code\` (\`university_id\`, \`code\`),
    KEY \`IDX_acad_batches_univ_dept_active\` (\`university_id\`, \`department_id\`, \`is_deleted\`, \`is_active\`),
    CONSTRAINT \`FK_acad_batches_university\` FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_acad_batches_department\` FOREIGN KEY (\`department_id\`) REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE RESTRICT,
    CONSTRAINT \`FK_acad_batches_institute\` FOREIGN KEY (\`institute_id\`) REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.STUDENT_ENROLLMENTS}\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    \`deleted_at\` DATETIME(6) NULL,
    \`university_id\` INT UNSIGNED NOT NULL,
    \`batch_id\` INT UNSIGNED NOT NULL,
    \`student_user_id\` INT UNSIGNED NOT NULL,
    \`mentor_user_id\` INT UNSIGNED NULL,
    \`enrollment_no\` VARCHAR(50) NOT NULL,
    \`roll_no\` VARCHAR(30) NULL,
    \`status\` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    \`is_deleted\` TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (\`id\`),
    KEY \`IDX_stu_enroll_univ_batch_stu\` (\`university_id\`, \`batch_id\`, \`student_user_id\`),
    KEY \`IDX_stu_enroll_univ_stu\` (\`university_id\`, \`student_user_id\`, \`is_deleted\`),
    CONSTRAINT \`FK_stu_enroll_university\` FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_stu_enroll_batch\` FOREIGN KEY (\`batch_id\`) REFERENCES \`${TABLE_NAMES.ACADEMIC_BATCHES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_stu_enroll_user\` FOREIGN KEY (\`student_user_id\`) REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.ACADEMIC_SUBJECTS}\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    \`deleted_at\` DATETIME(6) NULL,
    \`university_id\` INT UNSIGNED NOT NULL,
    \`batch_id\` INT UNSIGNED NOT NULL,
    \`department_id\` INT UNSIGNED NULL,
    \`faculty_user_id\` INT UNSIGNED NULL,
    \`code\` VARCHAR(60) NOT NULL,
    \`name\` VARCHAR(200) NOT NULL,
    \`subject_type\` VARCHAR(30) NOT NULL DEFAULT 'THEORY',
    \`credits\` DECIMAL(4,1) NOT NULL DEFAULT 4.0,
    \`semester\` SMALLINT UNSIGNED NULL,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`is_deleted\` TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (\`id\`),
    KEY \`IDX_acad_subj_univ_batch_code\` (\`university_id\`, \`batch_id\`, \`code\`),
    KEY \`IDX_acad_subj_univ_faculty\` (\`university_id\`, \`faculty_user_id\`, \`is_deleted\`),
    CONSTRAINT \`FK_acad_subj_university\` FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_acad_subj_batch\` FOREIGN KEY (\`batch_id\`) REFERENCES \`${TABLE_NAMES.ACADEMIC_BATCHES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_acad_subj_department\` FOREIGN KEY (\`department_id\`) REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE SET NULL,
    CONSTRAINT \`FK_acad_subj_faculty\` FOREIGN KEY (\`faculty_user_id\`) REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.ACADEMIC_TIMETABLE}\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    \`deleted_at\` DATETIME(6) NULL,
    \`university_id\` INT UNSIGNED NOT NULL,
    \`batch_id\` INT UNSIGNED NOT NULL,
    \`subject_id\` INT UNSIGNED NOT NULL,
    \`faculty_user_id\` INT UNSIGNED NULL,
    \`day_of_week\` VARCHAR(15) NOT NULL,
    \`start_time\` VARCHAR(10) NOT NULL,
    \`end_time\` VARCHAR(10) NOT NULL,
    \`room_no\` VARCHAR(60) NULL,
    \`session_type\` VARCHAR(30) NOT NULL DEFAULT 'LECTURE',
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`is_deleted\` TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (\`id\`),
    KEY \`IDX_acad_tt_univ_batch_day\` (\`university_id\`, \`batch_id\`, \`day_of_week\`, \`is_deleted\`),
    KEY \`IDX_acad_tt_univ_faculty\` (\`university_id\`, \`faculty_user_id\`, \`is_deleted\`),
    CONSTRAINT \`FK_acad_tt_university\` FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_acad_tt_batch\` FOREIGN KEY (\`batch_id\`) REFERENCES \`${TABLE_NAMES.ACADEMIC_BATCHES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_acad_tt_subject\` FOREIGN KEY (\`subject_id\`) REFERENCES \`${TABLE_NAMES.ACADEMIC_SUBJECTS}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_acad_tt_faculty\` FOREIGN KEY (\`faculty_user_id\`) REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.ATTENDANCE_RECORDS}\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    \`deleted_at\` DATETIME(6) NULL,
    \`university_id\` INT UNSIGNED NOT NULL,
    \`batch_id\` INT UNSIGNED NOT NULL,
    \`subject_id\` INT UNSIGNED NOT NULL,
    \`student_user_id\` INT UNSIGNED NOT NULL,
    \`marked_by_user_id\` INT UNSIGNED NOT NULL,
    \`attendance_date\` DATE NOT NULL,
    \`session_slot\` VARCHAR(40) NOT NULL DEFAULT 'LECTURE',
    \`status\` ENUM('PRESENT', 'ABSENT', 'OD') NOT NULL DEFAULT 'PRESENT',
    \`remarks\` VARCHAR(255) NULL,
    \`is_deleted\` TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (\`id\`),
    KEY \`IDX_att_univ_subj_stu_date_slot\` (\`university_id\`, \`subject_id\`, \`student_user_id\`, \`attendance_date\`, \`session_slot\`),
    KEY \`IDX_att_univ_stu_deleted\` (\`university_id\`, \`student_user_id\`, \`is_deleted\`),
    KEY \`IDX_att_univ_subj_date\` (\`university_id\`, \`subject_id\`, \`attendance_date\`, \`is_deleted\`),
    CONSTRAINT \`FK_att_university\` FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_att_batch\` FOREIGN KEY (\`batch_id\`) REFERENCES \`${TABLE_NAMES.ACADEMIC_BATCHES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_att_subject\` FOREIGN KEY (\`subject_id\`) REFERENCES \`${TABLE_NAMES.ACADEMIC_SUBJECTS}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_att_student\` FOREIGN KEY (\`student_user_id\`) REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_att_marker\` FOREIGN KEY (\`marked_by_user_id\`) REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.ACADEMIC_MATERIALS}\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    \`deleted_at\` DATETIME(6) NULL,
    \`university_id\` INT UNSIGNED NOT NULL,
    \`batch_id\` INT UNSIGNED NOT NULL,
    \`subject_id\` INT UNSIGNED NOT NULL,
    \`uploaded_by_user_id\` INT UNSIGNED NOT NULL,
    \`material_type\` VARCHAR(20) NOT NULL DEFAULT 'NOTE',
    \`title\` VARCHAR(255) NOT NULL,
    \`description\` TEXT NULL,
    \`due_date\` DATE NULL,
    \`file_name\` VARCHAR(255) NULL,
    \`mime_type\` VARCHAR(120) NULL,
    \`file_size\` INT UNSIGNED NULL,
    \`storage_path\` VARCHAR(500) NULL,
    \`file_url\` VARCHAR(500) NULL,
    \`is_deleted\` TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (\`id\`),
    KEY \`IDX_acad_mat_univ_subj\` (\`university_id\`, \`subject_id\`, \`is_deleted\`),
    KEY \`IDX_acad_mat_univ_batch\` (\`university_id\`, \`batch_id\`, \`is_deleted\`),
    CONSTRAINT \`FK_acad_mat_university\` FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_acad_mat_batch\` FOREIGN KEY (\`batch_id\`) REFERENCES \`${TABLE_NAMES.ACADEMIC_BATCHES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_acad_mat_subject\` FOREIGN KEY (\`subject_id\`) REFERENCES \`${TABLE_NAMES.ACADEMIC_SUBJECTS}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_acad_mat_uploader\` FOREIGN KEY (\`uploaded_by_user_id\`) REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export class CreateAcademicModuleTables1700000000026
  implements MigrationInterface
{
  name = 'CreateAcademicModuleTables1700000000026';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const ddl of ACADEMIC_MODULE_DDL) {
      await queryRunner.query(ddl);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ACADEMIC_MATERIALS}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ATTENDANCE_RECORDS}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ACADEMIC_TIMETABLE}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ACADEMIC_SUBJECTS}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.STUDENT_ENROLLMENTS}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ACADEMIC_BATCHES}\``,
    );
  }
}
