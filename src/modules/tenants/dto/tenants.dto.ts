import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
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
  isActive?: boolean;
}
