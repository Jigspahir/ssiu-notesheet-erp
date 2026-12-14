import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  BudgetStatus,
  NotesheetPriority,
  NotesheetRoutingMode,
  NotesheetType,
  NotesheetVisibility,
} from '../../../common/enums';
import { FundTransferDetailsDto } from './create-notesheet.dto';
import { CreateNotesheetItemDto } from './notesheet-item.dto';

export class UpdateNotesheetDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  instituteId?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  departmentId?: number;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @ValidateIf(
    (o: UpdateNotesheetDto) =>
      o.targetUnitId !== undefined && o.targetUnitId !== null,
  )
  @IsInt()
  @Min(1)
  targetUnitId?: number | null;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @ValidateIf(
    (o: UpdateNotesheetDto) =>
      o.coInitiatorUserId !== undefined && o.coInitiatorUserId !== null,
  )
  @IsInt()
  @Min(1)
  coInitiatorUserId?: number | null;

  @IsOptional()
  @IsEnum(NotesheetRoutingMode)
  routingMode?: NotesheetRoutingMode;

  @IsOptional()
  @IsEnum(NotesheetType)
  notesheetType?: NotesheetType;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  subject?: string;

  @IsOptional()
  @IsEnum(NotesheetPriority)
  priority?: NotesheetPriority;

  @IsOptional()
  @IsEnum(NotesheetVisibility)
  visibility?: NotesheetVisibility;

  @IsOptional()
  @IsDateString()
  requiredByDate?: string | null;

  @IsOptional()
  @IsDateString()
  workflowDueDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  referenceNo?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  relatedNotesheetId?: number | null;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  description?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(15000)
  detailedJustification?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  requestedAction?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  routingNotes?: string | null;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === ''
      ? null
      : typeof value === 'string'
        ? value.trim()
        : value,
  )
  @ValidateIf(
    (o: UpdateNotesheetDto) =>
      o.attachmentUrl !== undefined && o.attachmentUrl !== null,
  )
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'Attachment URL must be a valid https:// URL' },
  )
  @MaxLength(1000)
  attachmentUrl?: string | null;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === ''
      ? null
      : typeof value === 'string'
        ? value.trim()
        : value,
  )
  @ValidateIf(
    (o: UpdateNotesheetDto) =>
      o.attachmentTitle !== undefined && o.attachmentTitle !== null,
  )
  @IsString()
  @MaxLength(255)
  attachmentTitle?: string | null;

  @IsOptional()
  @IsBoolean()
  hasFinancialExpenditure?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  requestedAmount?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  budgetHead?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  expenseCategory?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  expensePurpose?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  payeeName?: string | null;

  @IsOptional()
  @IsEnum(BudgetStatus)
  budgetStatus?: BudgetStatus;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CreateNotesheetItemDto)
  items?: CreateNotesheetItemDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => FundTransferDetailsDto)
  fundTransferDetails?: FundTransferDetailsDto | null;
}
