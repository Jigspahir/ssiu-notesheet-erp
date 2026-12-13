import { IsEnum, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { ProfileChangeRequestCategory } from '../../core/entities';

export class CreateProfileChangeRequestDto {
  @IsEnum(ProfileChangeRequestCategory)
  requestCategory: ProfileChangeRequestCategory;

  @IsString()
  @IsNotEmpty()
  @MinLength(3, { message: 'Requested details must be at least 3 characters' })
  @MaxLength(1500)
  requestedDetails: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(3, { message: 'Reason must be at least 3 characters' })
  @MaxLength(1500)
  reason: string;
}
