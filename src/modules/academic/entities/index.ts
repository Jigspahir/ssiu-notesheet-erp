import { AcademicBatch } from './academic-batch.entity';
import { AcademicCalendarEvent } from './academic-calendar-event.entity';
import { AcademicMaterial } from './academic-material.entity';
import { AcademicSubject } from './academic-subject.entity';
import { AcademicTimetable } from './academic-timetable.entity';
import { AttendanceAuditLog } from './attendance-audit-log.entity';
import { AttendanceRecord } from './attendance-record.entity';
import { BosSyllabusVersion } from './bos-syllabus-version.entity';
import { ExtraLectureRequest } from './extra-lecture-request.entity';
import { FacultyWorkloadRule } from './faculty-workload-rule.entity';
import { StudentEnrollment } from './student-enrollment.entity';

export {
  AcademicBatch,
  AcademicCalendarEvent,
  AcademicMaterial,
  AcademicSubject,
  AcademicTimetable,
  AttendanceAuditLog,
  AttendanceRecord,
  BosSyllabusVersion,
  ExtraLectureRequest,
  FacultyWorkloadRule,
  StudentEnrollment,
};

export const ACADEMIC_ENTITIES = [
  AcademicBatch,
  StudentEnrollment,
  AcademicSubject,
  AcademicTimetable,
  AttendanceRecord,
  AcademicMaterial,
  AcademicCalendarEvent,
  BosSyllabusVersion,
  FacultyWorkloadRule,
  AttendanceAuditLog,
  ExtraLectureRequest,
] as const;
