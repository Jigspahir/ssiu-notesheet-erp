import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  AcademicCalendarEventType,
  AcademicDayOfWeek,
  AcademicMaterialType,
  AcademicSessionType,
  AcademicSubjectType,
  AttendanceStatus,
  BosSyllabusStatus,
  TimetableStatus,
} from '../../../common/enums';

function trimOrNull(val: unknown): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed === '' ? null : trimmed;
  }
  return val as string;
}

export class CreateAcademicBatchDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departmentId: number;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  instituteId?: number | null;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  code: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(120)
  programName?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(30)
  batchYear?: string | null;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  @Max(12)
  semester?: number | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(30)
  division?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(30)
  academicYear?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateAcademicBatchDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departmentId?: number;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  instituteId?: number | null;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(120)
  programName?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(30)
  batchYear?: string | null;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  @Max(12)
  semester?: number | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(30)
  division?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(30)
  academicYear?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class EnrollStudentsDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  batchId: number;

  @IsArray()
  @ArrayMinSize(1)
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  studentUserIds: number[];

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  mentorUserId?: number | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(50)
  enrollmentNo?: string | null;
}

export class UpdateEnrollmentDto {
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  mentorUserId?: number | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(50)
  enrollmentNo?: string | null;
}

export class CreateAcademicSubjectDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  batchId: number;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  departmentId?: number | null;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  facultyUserId?: number | null;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  code: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsEnum(AcademicSubjectType)
  subjectType?: AcademicSubjectType;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(20)
  credits?: number;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  @Max(12)
  semester?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateAcademicSubjectDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  batchId?: number;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  departmentId?: number | null;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  facultyUserId?: number | null;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsEnum(AcademicSubjectType)
  subjectType?: AcademicSubjectType;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(20)
  credits?: number;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  @Max(12)
  semester?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateTimetableSlotDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  batchId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  subjectId: number;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  facultyUserId?: number | null;

  @IsEnum(AcademicDayOfWeek)
  dayOfWeek: AcademicDayOfWeek;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'startTime must be HH:MM (24h)' })
  startTime: string;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'endTime must be HH:MM (24h)' })
  endTime: string;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(60)
  roomNo?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(60)
  roomCode?: string | null;

  @IsOptional()
  @IsEnum(AcademicSessionType)
  sessionType?: AcademicSessionType;

  @IsOptional()
  @IsEnum(AcademicSessionType)
  slotType?: AcademicSessionType;

  @IsOptional()
  @IsEnum(TimetableStatus)
  status?: TimetableStatus;
}

export class UpdateTimetableSlotDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  subjectId?: number;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  facultyUserId?: number | null;

  @IsOptional()
  @IsEnum(AcademicDayOfWeek)
  dayOfWeek?: AcademicDayOfWeek;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'startTime must be HH:MM (24h)' })
  startTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'endTime must be HH:MM (24h)' })
  endTime?: string;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(60)
  roomNo?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(60)
  roomCode?: string | null;

  @IsOptional()
  @IsEnum(AcademicSessionType)
  sessionType?: AcademicSessionType;

  @IsOptional()
  @IsEnum(AcademicSessionType)
  slotType?: AcademicSessionType;

  @IsOptional()
  @IsEnum(TimetableStatus)
  status?: TimetableStatus;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class PublishTimetableDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  batchId: number;
}

export class AttendanceItemDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  studentUserId: number;

  @IsEnum(AttendanceStatus)
  status: AttendanceStatus;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(255)
  remarks?: string | null;
}

export class MarkAttendanceDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  subjectId: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'attendanceDate must be YYYY-MM-DD',
  })
  attendanceDate: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() ? value.trim() : 'LECTURE',
  )
  @IsString()
  @MaxLength(40)
  sessionSlot?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AttendanceItemDto)
  records: AttendanceItemDto[];

  @IsOptional()
  @IsBoolean()
  isExtraLecture?: boolean;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(255)
  extraReason?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(255)
  overrideReason?: string | null;
}

export class CreateAcademicMaterialDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  subjectId: number;

  @IsOptional()
  @IsEnum(AcademicMaterialType)
  materialType?: AcademicMaterialType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(4000)
  description?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dueDate must be YYYY-MM-DD',
  })
  dueDate?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(500)
  @Matches(/^https?:\/\/.+/i, {
    message: 'fileUrl must start with http:// or https://',
  })
  fileUrl?: string | null;
}

export class CreateCalendarEventDto {
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  departmentId?: number | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  title: string;

  @IsEnum(AcademicCalendarEventType)
  eventType: AcademicCalendarEventType;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'startDate must be YYYY-MM-DD',
  })
  startDate: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'endDate must be YYYY-MM-DD',
  })
  endDate: string;

  @IsOptional()
  @IsBoolean()
  blocksAttendance?: boolean;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(2000)
  description?: string | null;
}

export class CreateBosSyllabusDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  subjectId: number;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  departmentId?: number | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  versionCode: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  effectiveAcademicYear: string;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(4000)
  syllabusSummary?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(500)
  @Matches(/^https?:\/\/.+/i, {
    message: 'documentUrl must start with http:// or https://',
  })
  documentUrl?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'approvedDate must be YYYY-MM-DD',
  })
  approvedDate?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(150)
  approvedByName?: string | null;

  @IsOptional()
  @IsEnum(BosSyllabusStatus)
  status?: BosSyllabusStatus;
}

export class UpdateBosSyllabusDto {
  @IsOptional()
  @IsEnum(BosSyllabusStatus)
  status?: BosSyllabusStatus;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(4000)
  syllabusSummary?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'approvedDate must be YYYY-MM-DD',
  })
  approvedDate?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(150)
  approvedByName?: string | null;
}

export class UpsertWorkloadRuleDto {
  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(40)
  roleCode?: string | null;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  facultyUserId?: number | null;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(60)
  maxWeeklyHours: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(16)
  maxDailyHours?: number;
}

export class CreateExtraLectureRequestDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  subjectId: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'attendanceDate must be YYYY-MM-DD',
  })
  attendanceDate: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() ? value.trim() : 'LECTURE',
  )
  @IsString()
  @MaxLength(40)
  sessionSlot?: string;

  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @IsNotEmpty({ message: 'Reason is required for extra lecture approval' })
  @MaxLength(500)
  reason: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttendanceItemDto)
  records?: AttendanceItemDto[];
}

export class ReviewExtraLectureRequestDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^(APPROVE|REJECT)$/, {
    message: 'action must be APPROVE or REJECT',
  })
  action: 'APPROVE' | 'REJECT';

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(255)
  remarks?: string | null;
}
