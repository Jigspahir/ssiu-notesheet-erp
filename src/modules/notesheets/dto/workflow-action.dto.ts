import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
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
import { BudgetStatus, RoleCode, WorkflowAction } from '../../../common/enums';
import { FundTransferDetailsDto } from './create-notesheet.dto';
import { CreateNotesheetItemDto } from './notesheet-item.dto';

export class ApproverRevisionDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  subject?: string;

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
    (o: ApproverRevisionDto) =>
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
    (o: ApproverRevisionDto) =>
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

export class RecordRoInwardDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9/_-]+$/, {
    message:
      'R.O Inward Number may contain only letters, numbers, hyphens, underscores, and slashes',
  })
  roInwardNumber?: string;
}

export class WorkflowActionDto {
  @IsEnum(WorkflowAction)
  action: WorkflowAction;

  @IsOptional()
  @IsEnum(RoleCode)
  targetRole?: RoleCode;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9/_-]+$/, {
    message:
      'R.O Inward Number may contain only letters, numbers, hyphens, underscores, and slashes',
  })
  roInwardNumber?: string;

  @IsOptional()
  @IsBoolean()
  autoGenerateInward?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  sanctionedAmount?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => ApproverRevisionDto)
  revisions?: ApproverRevisionDto;
}

export class RecordPaymentDto {
  @IsString()
  @IsNotEmpty({ message: 'Payment / Voucher / UTR reference is required' })
  @MaxLength(150)
  paymentReference: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;
}
