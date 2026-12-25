export enum AcademicSubjectType {
  THEORY = 'THEORY',
  LAB = 'LAB',
  PRACTICAL = 'PRACTICAL',
  ELECTIVE = 'ELECTIVE',
}

export enum AcademicDayOfWeek {
  MONDAY = 'MONDAY',
  TUESDAY = 'TUESDAY',
  WEDNESDAY = 'WEDNESDAY',
  THURSDAY = 'THURSDAY',
  FRIDAY = 'FRIDAY',
  SATURDAY = 'SATURDAY',
}

export enum AcademicSessionType {
  LECTURE = 'LECTURE',
  LAB = 'LAB',
  TUTORIAL = 'TUTORIAL',
}

export enum AttendanceStatus {
  PRESENT = 'PRESENT',
  ABSENT = 'ABSENT',
  OD = 'OD',
}

export enum AcademicMaterialType {
  NOTE = 'NOTE',
  ASSIGNMENT = 'ASSIGNMENT',
  SYLLABUS = 'SYLLABUS',
  REFERENCE = 'REFERENCE',
}

export enum StudentEnrollmentStatus {
  ACTIVE = 'ACTIVE',
  DROPPED = 'DROPPED',
  COMPLETED = 'COMPLETED',
}

export enum TimetableStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
}

export enum AcademicCalendarEventType {
  HOLIDAY = 'HOLIDAY',
  EXAM = 'EXAM',
  WORKING_SATURDAY = 'WORKING_SATURDAY',
  SUNDAY_WORKING = 'SUNDAY_WORKING',
  VACATION = 'VACATION',
  EVENT = 'EVENT',
}

export enum BosSyllabusStatus {
  DRAFT = 'DRAFT',
  APPROVED = 'APPROVED',
  ARCHIVED = 'ARCHIVED',
}

export enum ExtraLectureApprovalStatus {
  PENDING_HOD = 'PENDING_HOD',
  PENDING_HOI = 'PENDING_HOI',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}
