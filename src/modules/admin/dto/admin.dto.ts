import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  AccessScope,
  AuditAction,
  DepartmentType,
  NotesheetAction,
  RoleCode,
} from '../../../common/enums';
import {
  ProfileChangeRequestCategory,
  ProfileChangeRequestStatus,
} from '../../core/entities';

function transformNullableId(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const num = Number(value);
  return Number.isNaN(num) ? (value as unknown as number) : num;
}

function transformNullableString(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  return value as string;
}

export class ListAdminUsersQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  roleId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departmentId?: number;

  @IsOptional()
  @Transform(({ value }) =>
    value === undefined || value === ''
      ? undefined
      : value === true || value === 'true',
  )
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsIn(['ASSIGNED', 'UNASSIGNED', 'INACTIVE'])
  mentorStatus?: 'ASSIGNED' | 'UNASSIGNED' | 'INACTIVE';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 25;
}

export class CreateAdminUserDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  fullName: string;

  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(128)
  password?: string | null;

  @IsOptional()
  @IsBoolean()
  autoGeneratePassword?: boolean;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  roleId: number;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  instituteId?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  institute_id?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  departmentId?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  department_id?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  officeId?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  office_id?: number | null;

  @IsOptional()
  @IsEnum(AccessScope)
  accessScope?: AccessScope;

  @IsOptional()
  @IsObject()
  permissions?: Record<string, unknown>;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(50)
  employeeCode?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(150)
  designation?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(30)
  mobileNumber?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(500)
  @Matches(/^https?:\/\/.+/i, {
    message: 'Photo URL must be an http:// or https:// URL',
  })
  photoUrl?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(50)
  enrollmentNo?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(150)
  program?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(30)
  gender?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(15)
  bloodGroup?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  canViewPriorHistory?: boolean;

  @IsOptional()
  @IsBoolean()
  canRouteDirectRegistrar?: boolean;
}

export class UpdateAdminUserDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  fullName?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  roleId?: number;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  instituteId?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  institute_id?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  departmentId?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  department_id?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  officeId?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  office_id?: number | null;

  @IsOptional()
  @IsEnum(AccessScope)
  accessScope?: AccessScope;

  @IsOptional()
  @IsObject()
  permissions?: Record<string, unknown>;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(50)
  employeeCode?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(150)
  designation?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(30)
  mobileNumber?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(500)
  @Matches(/^https?:\/\/.+/i, {
    message: 'Photo URL must be an http:// or https:// URL',
  })
  photoUrl?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(50)
  enrollmentNo?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(150)
  program?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(30)
  gender?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(15)
  bloodGroup?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  canViewPriorHistory?: boolean;

  @IsOptional()
  @IsBoolean()
  canRouteDirectRegistrar?: boolean;

  @IsOptional()
  @IsBoolean()
  resetEffectiveFrom?: boolean;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(255)
  assignmentReason?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'New password must be at least 8 characters' })
  @MaxLength(128)
  password?: string;

  @IsOptional()
  @IsBoolean()
  autoGeneratePassword?: boolean;
}

export class ListAdminDepartmentsQueryDto {
  @IsOptional()
  @IsEnum(DepartmentType)
  type?: DepartmentType;

  @IsOptional()
  @Transform(({ value }) =>
    value === undefined || value === ''
      ? undefined
      : value === true || value === 'true',
  )
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;
}

export class CreateAdminDepartmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'Unit code may only contain letters, numbers, underscores, and hyphens',
  })
  code: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @IsOptional()
  @IsEnum(DepartmentType)
  type?: DepartmentType;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  parentId?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  canViewPriorHistory?: boolean;

  @IsOptional()
  @IsBoolean()
  allowDirectRegistrar?: boolean;
}

export class UpdateAdminDepartmentDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  @Matches(/^[A-Za-z0-9_-]+$/, {
    message: 'Unit code may only contain letters, numbers, underscores, and hyphens',
  })
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsEnum(DepartmentType)
  type?: DepartmentType;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  parentId?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  canViewPriorHistory?: boolean;

  @IsOptional()
  @IsBoolean()
  allowDirectRegistrar?: boolean;
}

export class ListAdminAuditLogsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId?: number;

  @IsOptional()
  @IsEnum(AuditAction)
  action?: AuditAction;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  entityName?: string;

  @IsOptional()
  @IsIn(['ASSIGNED', 'UNASSIGNED', 'INACTIVE'])
  mentorStatus?: 'ASSIGNED' | 'UNASSIGNED' | 'INACTIVE';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 25;
}

export class ListAdminNotesheetHistoryQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId?: number;

  @IsOptional()
  @IsEnum(NotesheetAction)
  action?: NotesheetAction;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  outwardNumber?: string;

  @IsOptional()
  @IsIn(['ASSIGNED', 'UNASSIGNED', 'INACTIVE'])
  mentorStatus?: 'ASSIGNED' | 'UNASSIGNED' | 'INACTIVE';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 25;
}

export class GetAdminActivityReportQueryDto {
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId?: number;

  @IsOptional()
  @IsEnum(RoleCode)
  roleCode?: RoleCode;

  @IsOptional()
  @IsIn(['ALL', 'LOGIN', 'ADMIN_ACTION', 'NOTESHEET_CHANGE'])
  actionType?: 'ALL' | 'LOGIN' | 'ADMIN_ACTION' | 'NOTESHEET_CHANGE' = 'ALL';

  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 200;
}

export class ListAdminProfileChangeRequestsQueryDto {
  @IsOptional()
  @IsEnum(ProfileChangeRequestStatus)
  status?: ProfileChangeRequestStatus;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  assignedToUserId?: number | null;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;
}

export class UpdateAdminProfileChangeRequestDto {
  @IsOptional()
  @IsEnum(ProfileChangeRequestStatus)
  status?: ProfileChangeRequestStatus;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  assignedToUserId?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(500)
  resolutionNote?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(500)
  adminNotes?: string | null;
}

export class GetAdminTicketsWorkReportQueryDto {
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  assignedToUserId?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;
}

export class ListAdminStudentsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  instituteId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departmentId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  semester?: number;

  @IsOptional()
  @Transform(({ value }) =>
    value === undefined || value === ''
      ? undefined
      : value === true || value === 'true',
  )
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsIn(['ASSIGNED', 'UNASSIGNED', 'INACTIVE'])
  mentorStatus?: 'ASSIGNED' | 'UNASSIGNED' | 'INACTIVE';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 25;
}

export class CreateAdminStudentDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  fullName: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'Enrollment number is required' })
  @MaxLength(50)
  enrollmentNo: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  instituteId?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  departmentId?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  @Max(12)
  semester?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(20)
  batchYear?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(150)
  program?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  counselorId?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  @MaxLength(128)
  password?: string | null;

  @IsOptional()
  @IsBoolean()
  autoGeneratePassword?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateAdminStudentDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  fullName?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  enrollmentNo?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  instituteId?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  departmentId?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  @Max(12)
  semester?: number | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(20)
  batchYear?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MaxLength(150)
  program?: string | null;

  @IsOptional()
  @Transform(({ value }) => transformNullableId(value))
  @IsInt()
  @Min(1)
  counselorId?: number | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Transform(({ value }) => transformNullableString(value))
  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  @MaxLength(128)
  password?: string | null;

  @IsOptional()
  @IsBoolean()
  autoGeneratePassword?: boolean;
}

export class BulkImportStudentRowDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  rowNumber?: number;

  @IsOptional()
  @IsString()
  enrollmentNo?: string;

  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  instituteCode?: string;

  @IsOptional()
  @IsString()
  departmentCode?: string;

  @IsOptional()
  @IsString()
  semester?: string;

  @IsOptional()
  @IsString()
  batchYear?: string;

  @IsOptional()
  @IsString()
  mentorEmail?: string;

  @IsOptional()
  @IsString()
  password?: string;
}

export class BulkImportStudentsDto {
  @IsOptional()
  rows?: BulkImportStudentRowDto[];
}

export class BulkImportUserRowDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  rowNumber?: number;

  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  roleCode?: string;

  @IsOptional()
  @IsString()
  employeeCode?: string;

  @IsOptional()
  @IsString()
  instituteCode?: string;

  @IsOptional()
  @IsString()
  departmentCode?: string;

  @IsOptional()
  @IsString()
  officeCode?: string;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  password?: string;
}

export class BulkImportUsersDto {
  @IsOptional()
  rows?: BulkImportUserRowDto[];
}
