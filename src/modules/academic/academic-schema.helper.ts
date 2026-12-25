import { DataSource, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';

export const ACADEMIC_GOVERNANCE_DDL: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.ACADEMIC_CALENDAR_EVENTS}\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    \`deleted_at\` DATETIME(6) NULL,
    \`university_id\` INT UNSIGNED NOT NULL,
    \`department_id\` INT UNSIGNED NULL,
    \`title\` VARCHAR(180) NOT NULL,
    \`event_type\` VARCHAR(30) NOT NULL DEFAULT 'HOLIDAY',
    \`start_date\` DATE NOT NULL,
    \`end_date\` DATE NOT NULL,
    \`blocks_attendance\` TINYINT(1) NOT NULL DEFAULT 1,
    \`description\` TEXT NULL,
    \`is_deleted\` TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (\`id\`),
    KEY \`IDX_acad_cal_univ_dates\` (\`university_id\`, \`start_date\`, \`end_date\`, \`is_deleted\`),
    CONSTRAINT \`FK_acad_cal_university\` FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_acad_cal_department\` FOREIGN KEY (\`department_id\`) REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.BOS_SYLLABUS_VERSIONS}\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    \`deleted_at\` DATETIME(6) NULL,
    \`university_id\` INT UNSIGNED NOT NULL,
    \`subject_id\` INT UNSIGNED NOT NULL,
    \`department_id\` INT UNSIGNED NULL,
    \`version_code\` VARCHAR(50) NOT NULL,
    \`effective_academic_year\` VARCHAR(30) NOT NULL,
    \`syllabus_summary\` TEXT NULL,
    \`document_url\` VARCHAR(500) NULL,
    \`approved_date\` DATE NULL,
    \`approved_by_name\` VARCHAR(150) NULL,
    \`status\` VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    \`is_deleted\` TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (\`id\`),
    KEY \`IDX_bos_univ_subj_status\` (\`university_id\`, \`subject_id\`, \`status\`, \`is_deleted\`),
    CONSTRAINT \`FK_bos_university\` FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_bos_subject\` FOREIGN KEY (\`subject_id\`) REFERENCES \`${TABLE_NAMES.ACADEMIC_SUBJECTS}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_bos_department\` FOREIGN KEY (\`department_id\`) REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.FACULTY_WORKLOAD_RULES}\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    \`deleted_at\` DATETIME(6) NULL,
    \`university_id\` INT UNSIGNED NOT NULL,
    \`role_code\` VARCHAR(40) NULL,
    \`faculty_user_id\` INT UNSIGNED NULL,
    \`max_weekly_hours\` DECIMAL(5,2) NOT NULL DEFAULT 18.00,
    \`max_daily_hours\` DECIMAL(5,2) NOT NULL DEFAULT 6.00,
    \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
    \`is_deleted\` TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (\`id\`),
    KEY \`IDX_wl_univ_faculty_active\` (\`university_id\`, \`faculty_user_id\`, \`is_deleted\`, \`is_active\`),
    CONSTRAINT \`FK_wl_university\` FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_wl_faculty\` FOREIGN KEY (\`faculty_user_id\`) REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.ATTENDANCE_AUDIT_LOGS}\` (
    \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    \`deleted_at\` DATETIME(6) NULL,
    \`university_id\` INT UNSIGNED NOT NULL,
    \`batch_id\` INT UNSIGNED NOT NULL,
    \`subject_id\` INT UNSIGNED NOT NULL,
    \`attendance_date\` DATE NOT NULL,
    \`session_slot\` VARCHAR(40) NOT NULL DEFAULT 'LECTURE',
    \`actor_user_id\` INT UNSIGNED NOT NULL,
    \`action\` VARCHAR(40) NOT NULL,
    \`is_extra_lecture\` TINYINT(1) NOT NULL DEFAULT 0,
    \`extra_reason\` VARCHAR(255) NULL,
    \`total_students\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`present_count\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`absent_count\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`od_count\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`details_json\` TEXT NULL,
    \`is_deleted\` TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (\`id\`),
    KEY \`IDX_att_audit_univ_subj_date\` (\`university_id\`, \`subject_id\`, \`attendance_date\`, \`is_deleted\`),
    CONSTRAINT \`FK_att_audit_university\` FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_att_audit_batch\` FOREIGN KEY (\`batch_id\`) REFERENCES \`${TABLE_NAMES.ACADEMIC_BATCHES}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_att_audit_subject\` FOREIGN KEY (\`subject_id\`) REFERENCES \`${TABLE_NAMES.ACADEMIC_SUBJECTS}\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`FK_att_audit_actor\` FOREIGN KEY (\`actor_user_id\`) REFERENCES \`${TABLE_NAMES.USERS}\` (\`id\`) ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

async function hasColumn(
  executor: DataSource | QueryRunner,
  tableName: string,
  columnName: string,
): Promise<boolean> {
  const rows = (await executor.query(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    [tableName, columnName],
  )) as Array<{ cnt: string | number }>;
  return Number(rows[0]?.cnt ?? 0) > 0;
}

async function hasIndex(
  executor: DataSource | QueryRunner,
  tableName: string,
  indexName: string,
): Promise<boolean> {
  const rows = (await executor.query(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND INDEX_NAME = ?`,
    [tableName, indexName],
  )) as Array<{ cnt: string | number }>;
  return Number(rows[0]?.cnt ?? 0) > 0;
}

export async function applyAcademicGovernanceSchemaUpgrades(
  executor: DataSource | QueryRunner,
): Promise<void> {
  for (const ddl of ACADEMIC_GOVERNANCE_DDL) {
    await executor.query(ddl);
  }

  const ttAdditions: Array<[string, string]> = [
    [
      'room_code',
      `ALTER TABLE \`${TABLE_NAMES.ACADEMIC_TIMETABLE}\` ADD COLUMN \`room_code\` VARCHAR(60) NULL AFTER \`room_no\``,
    ],
    [
      'slot_type',
      `ALTER TABLE \`${TABLE_NAMES.ACADEMIC_TIMETABLE}\` ADD COLUMN \`slot_type\` VARCHAR(30) NOT NULL DEFAULT 'LECTURE' AFTER \`session_type\``,
    ],
    [
      'version',
      `ALTER TABLE \`${TABLE_NAMES.ACADEMIC_TIMETABLE}\` ADD COLUMN \`version\` INT UNSIGNED NOT NULL DEFAULT 1 AFTER \`slot_type\``,
    ],
    [
      'status',
      `ALTER TABLE \`${TABLE_NAMES.ACADEMIC_TIMETABLE}\` ADD COLUMN \`status\` VARCHAR(20) NOT NULL DEFAULT 'PUBLISHED' AFTER \`version\``,
    ],
  ];
  for (const [col, sql] of ttAdditions) {
    if (!(await hasColumn(executor, TABLE_NAMES.ACADEMIC_TIMETABLE, col))) {
      await executor.query(sql);
      if (col === 'room_code') {
        await executor.query(
          `UPDATE \`${TABLE_NAMES.ACADEMIC_TIMETABLE}\` SET \`room_code\` = \`room_no\` WHERE \`room_code\` IS NULL AND \`room_no\` IS NOT NULL`,
        );
      }
      if (col === 'slot_type') {
        await executor.query(
          `UPDATE \`${TABLE_NAMES.ACADEMIC_TIMETABLE}\` SET \`slot_type\` = \`session_type\``,
        );
      }
    }
  }

  if (
    !(await hasIndex(
      executor,
      TABLE_NAMES.ACADEMIC_TIMETABLE,
      'IDX_acad_tt_univ_status_ver',
    ))
  ) {
    await executor.query(
      `ALTER TABLE \`${TABLE_NAMES.ACADEMIC_TIMETABLE}\`
       ADD KEY \`IDX_acad_tt_univ_status_ver\` (\`university_id\`, \`batch_id\`, \`status\`, \`version\`, \`is_deleted\`)`,
    );
  }

  const attAdditions: Array<[string, string]> = [
    [
      'is_extra_lecture',
      `ALTER TABLE \`${TABLE_NAMES.ATTENDANCE_RECORDS}\` ADD COLUMN \`is_extra_lecture\` TINYINT(1) NOT NULL DEFAULT 0 AFTER \`remarks\``,
    ],
    [
      'extra_reason',
      `ALTER TABLE \`${TABLE_NAMES.ATTENDANCE_RECORDS}\` ADD COLUMN \`extra_reason\` VARCHAR(255) NULL AFTER \`is_extra_lecture\``,
    ],
  ];
  for (const [col, sql] of attAdditions) {
    if (!(await hasColumn(executor, TABLE_NAMES.ATTENDANCE_RECORDS, col))) {
      await executor.query(sql);
    }
  }

  if (
    !(await hasIndex(
      executor,
      TABLE_NAMES.ATTENDANCE_RECORDS,
      'UQ_att_session_student',
    ))
  ) {
    await executor.query(
      `DELETE a1 FROM \`${TABLE_NAMES.ATTENDANCE_RECORDS}\` a1
       INNER JOIN \`${TABLE_NAMES.ATTENDANCE_RECORDS}\` a2
         ON a1.university_id = a2.university_id
        AND a1.subject_id = a2.subject_id
        AND a1.student_user_id = a2.student_user_id
        AND a1.attendance_date = a2.attendance_date
        AND a1.session_slot = a2.session_slot
        AND a1.id < a2.id`,
    );
    await executor.query(
      `ALTER TABLE \`${TABLE_NAMES.ATTENDANCE_RECORDS}\`
       ADD UNIQUE KEY \`UQ_att_session_student\` (\`university_id\`, \`subject_id\`, \`student_user_id\`, \`attendance_date\`, \`session_slot\`)`,
    );
  }
}
