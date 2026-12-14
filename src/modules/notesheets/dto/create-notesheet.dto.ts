import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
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
import { CreateNotesheetItemDto } from './notesheet-item.dto';

export class FundTransferDetailsDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  beneficiaryName?: string;

  @IsOptional()
  @ValidateIf((o: FundTransferDetailsDto) => Boolean(o.accountNumber?.trim()))
  @IsString()
  @Matches(/^[A-Za-z0-9-]{6,34}$/, {
    message: 'Account number must be 6 to 34 alphanumeric characters',
  })
  @MaxLength(50)
  accountNumber?: string;

  @IsOptional()
  @ValidateIf((o: FundTransferDetailsDto) => Boolean(o.accountType))
  @IsIn(['SB', 'CB'])
  accountType?: 'SB' | 'CB';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  bankBranchName?: string;

  @IsOptional()
  @ValidateIf((o: FundTransferDetailsDto) => Boolean(o.ifscCode?.trim()))
  @IsString()
  @Matches(/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/, {
    message: 'IFSC code must be an 11-character valid format (e.g. SBIN0001234)',
  })
  @MaxLength(20)
  ifscCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  purpose?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  concernedPersonContact?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  policyRateReference?: string;
}

export class CreateNotesheetDto {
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
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @ValidateIf(
    (o: CreateNotesheetDto) =>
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
    (o: CreateNotesheetDto) =>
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

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  subject: string;

  @IsOptional()
  @IsEnum(NotesheetPriority)
  priority?: NotesheetPriority;

  @IsOptional()
  @IsEnum(NotesheetVisibility)
  visibility?: NotesheetVisibility;

  @IsOptional()
  @IsDateString()
  requiredByDate?: string;

  @IsOptional()
  @IsDateString()
  workflowDueDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  referenceNo?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  relatedNotesheetId?: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  description: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(15000)
  detailedJustification: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  requestedAction?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  routingNotes?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === ''
      ? null
      : typeof value === 'string'
        ? value.trim()
        : value,
  )
  @ValidateIf(
    (o: CreateNotesheetDto) =>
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
    (o: CreateNotesheetDto) =>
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
  requestedAmount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  budgetHead?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  expenseCategory?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  expensePurpose?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  payeeName?: string;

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

  @IsOptional()
  @IsBoolean()
  submitImmediately?: boolean;
}
