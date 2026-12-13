import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateProfileChangeRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  requestCategory?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  requestedField?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  requestedDetails?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1500)
  reason?: string | null;
}
