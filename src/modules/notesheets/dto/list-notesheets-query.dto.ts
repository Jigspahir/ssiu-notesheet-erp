import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  NotesheetPriority,
  NotesheetStatus,
  NotesheetType,
} from '../../../common/enums';

export class ListNotesheetsQueryDto {
  @IsOptional()
  @IsEnum(NotesheetStatus)
  status?: NotesheetStatus;

  @IsOptional()
  @IsEnum(NotesheetType)
  notesheetType?: NotesheetType;

  @IsOptional()
  @IsEnum(NotesheetPriority)
  priority?: NotesheetPriority;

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
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  inboxOnly?: boolean;

  @IsOptional()
  @IsIn(['active', 'prior'])
  scope?: 'active' | 'prior';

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
  limit?: number = 25;
}
