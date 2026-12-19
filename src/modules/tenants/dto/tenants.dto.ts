import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  AccessScope,
  BillingCycle,
  SubscriptionPaymentStatus,
  SubscriptionPlan,
} from '../../../common/enums';
import {
  normalizeTenantSlugInput,
  normalizeUniversityCodeInput,
} from '../../../common/utils/tenant-slug.util';

function trimOrNull(val: unknown): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed === '' ? null : trimmed;
  }
  return val as string;
}

export class CreateUniversityTenantDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? normalizeTenantSlugInput(value) : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Matches(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/, {
    message:
      'Slug must contain only lowercase letters, numbers, and hyphens (e.g. parul or ganpat)',
  })
  slug: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? normalizeUniversityCodeInput(value) : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  @Matches(/^[A-Z0-9_-]+$/, {
    message:
      'University code may contain only uppercase letters, numbers, underscores, and hyphens',
  })
  code: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(100)
  shortName?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(255)
  tagline?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(500)
  @Matches(/^(https?:\/\/.+|\/.+)/i, {
    message: 'Logo URL must be an https://, http://, or relative / path',
  })
  logoUrl?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(255)
  domain?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(500)
  address?: string | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  adminFullName: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(255)
  adminEmail: string;

  @IsString()
  @MinLength(8, { message: 'Admin password must be at least 8 characters' })
  @MaxLength(128)
  adminPassword: string;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(50)
  adminEmployeeCode?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(200)
  defaultDepartmentName?: string | null;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || null : value,
  )
  @IsString()
  @MaxLength(40)
  defaultDepartmentCode?: string | null;

  @IsOptional()
  @IsBoolean()
  allowSelfPasswordChange?: boolean;

  @IsOptional()
  @IsBoolean()
  seedStandardStructure?: boolean;

  @IsOptional()
  @IsEnum(SubscriptionPlan)
  planName?: SubscriptionPlan;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  maxUsers?: number;

  @IsOptional()
  @IsEnum(BillingCycle)
  billingCycle?: BillingCycle;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  annualAmount?: number;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'subscriptionStartDate must be YYYY-MM-DD',
  })
  subscriptionStartDate?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'subscriptionEndDate must be YYYY-MM-DD',
  })
  subscriptionEndDate?: string | null;

  @IsOptional()
  @IsEnum(SubscriptionPaymentStatus)
  paymentStatus?: SubscriptionPaymentStatus;

  @IsOptional()
  @IsBoolean()
  autoSuspendOnExpiry?: boolean;
}

export class UpdateUniversityTenantDto {
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? normalizeTenantSlugInput(value) : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  @Matches(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/, {
    message:
      'Slug must contain only lowercase letters, numbers, and hyphens',
  })
  slug?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? normalizeUniversityCodeInput(value) : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Code may contain only uppercase letters, numbers, _, and -',
  })
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(100)
  shortName?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(255)
  tagline?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(500)
  @Matches(/^(https?:\/\/.+|\/.+)/i, {
    message: 'Logo URL must be an https://, http://, or relative / path',
  })
  logoUrl?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(255)
  domain?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(500)
  address?: string | null;

  @IsOptional()
  @IsBoolean()
  allowSelfPasswordChange?: boolean;

  @IsOptional()
  @IsEnum(SubscriptionPlan)
  planName?: SubscriptionPlan;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  maxUsers?: number;

  @IsOptional()
  @IsEnum(BillingCycle)
  billingCycle?: BillingCycle;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  annualAmount?: number;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'subscriptionStartDate must be YYYY-MM-DD',
  })
  subscriptionStartDate?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'subscriptionEndDate must be YYYY-MM-DD',
  })
  subscriptionEndDate?: string | null;

  @IsOptional()
  @IsEnum(SubscriptionPaymentStatus)
  paymentStatus?: SubscriptionPaymentStatus;

  @IsOptional()
  @IsBoolean()
  autoSuspendOnExpiry?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsIn(['ACTIVE', 'SUSPENDED', 'INACTIVE'], {
    message: 'status must be ACTIVE, SUSPENDED, or INACTIVE',
  })
  status?: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
}

export class UpdateTenantPasswordPolicyDto {
  @IsBoolean()
  allowSelfPasswordChange: boolean;
}

export class UpdateTenantStatusDto {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsIn(['ACTIVE', 'SUSPENDED', 'INACTIVE'], {
    message: 'status must be ACTIVE, SUSPENDED, or INACTIVE',
  })
  status?: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
}

export class ResetTenantUserPasswordDto {
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'New password must be at least 8 characters' })
  @MaxLength(128, { message: 'New password cannot exceed 128 characters' })
  newPassword?: string;

  @IsOptional()
  @IsBoolean()
  autoGeneratePassword?: boolean;
}

export class CreateTenantUserDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  fullName: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  roleId?: number;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || undefined : value,
  )
  @IsString()
  @MaxLength(50)
  roleCode?: string;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt()
  @Min(1)
  instituteId?: number | null;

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
  officeId?: number | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(40)
  instituteCode?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(40)
  departmentCode?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(40)
  officeCode?: string | null;

  @IsOptional()
  @IsEnum(AccessScope)
  accessScope?: AccessScope;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(50)
  employeeCode?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(50)
  enrollmentNo?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(150)
  designation?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(128)
  password?: string;

  @IsOptional()
  @IsBoolean()
  autoGeneratePassword?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsIn(['ACTIVE', 'SUSPENDED', 'INACTIVE'], {
    message: 'status must be ACTIVE, SUSPENDED, or INACTIVE',
  })
  status?: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
}

export class BulkCreateTenantUsersDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CreateTenantUserDto)
  users: CreateTenantUserDto[];
}

export class ListSecurityLogsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  universityId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  actionType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;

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
  limit?: number = 30;
}

export class UpdateTenantSubscriptionDto {
  @IsOptional()
  @IsEnum(SubscriptionPlan)
  planName?: SubscriptionPlan;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  maxUsers?: number;

  @IsOptional()
  @IsEnum(BillingCycle)
  billingCycle?: BillingCycle;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  annualAmount?: number;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'subscriptionStartDate must be YYYY-MM-DD',
  })
  subscriptionStartDate?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'subscriptionEndDate must be YYYY-MM-DD',
  })
  subscriptionEndDate?: string | null;

  @IsOptional()
  @IsEnum(SubscriptionPaymentStatus)
  paymentStatus?: SubscriptionPaymentStatus;

  @IsOptional()
  @IsBoolean()
  autoSuspendOnExpiry?: boolean;
}

export class RecordSaasPaymentDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount: number;

  @IsOptional()
  @IsEnum(SubscriptionPlan)
  planName?: SubscriptionPlan;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  maxUsers?: number;

  @IsOptional()
  @IsEnum(BillingCycle)
  billingCycle?: BillingCycle;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  annualAmount?: number;

  @IsOptional()
  @IsEnum(SubscriptionPaymentStatus)
  paymentStatus?: SubscriptionPaymentStatus;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(60)
  paymentMethod?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(150)
  transactionReference?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'periodStart must be YYYY-MM-DD',
  })
  periodStart?: string | null;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'periodEnd must be YYYY-MM-DD',
  })
  periodEnd?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(60)
  extendMonths?: number;

  @IsOptional()
  @Transform(({ value }) => trimOrNull(value))
  @IsString()
  @MaxLength(500)
  notes?: string | null;

  @IsOptional()
  @IsBoolean()
  autoSuspendOnExpiry?: boolean;

  @IsOptional()
  @IsBoolean()
  reactivateIfSuspended?: boolean;
}
