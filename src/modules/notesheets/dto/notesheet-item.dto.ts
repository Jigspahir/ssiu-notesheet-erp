import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { NotesheetItemType } from '../../../common/enums';

export class CreateNotesheetItemDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  srNo?: number;

  @IsOptional()
  @IsEnum(NotesheetItemType)
  itemType?: NotesheetItemType;

  @ValidateIf((o: CreateNotesheetItemDto) => o.itemType !== NotesheetItemType.EXPERT_TA)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  itemDescription?: string;

  @ValidateIf((o: CreateNotesheetItemDto) => o.itemType !== NotesheetItemType.EXPERT_TA)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  qty?: number;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  unitLabel?: string;

  @ValidateIf((o: CreateNotesheetItemDto) => o.itemType !== NotesheetItemType.EXPERT_TA)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unitRate?: number;

  @ValidateIf((o: CreateNotesheetItemDto) => o.itemType === NotesheetItemType.EXPERT_TA)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  expertName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(350)
  expertDetails?: string;

  @ValidateIf((o: CreateNotesheetItemDto) => o.itemType === NotesheetItemType.EXPERT_TA)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  honorariumAmount?: number;

  @ValidateIf((o: CreateNotesheetItemDto) => o.itemType === NotesheetItemType.EXPERT_TA)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  travelDistanceKm?: number;

  @ValidateIf((o: CreateNotesheetItemDto) => o.itemType === NotesheetItemType.EXPERT_TA)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  taRatePerKm?: number;
}
