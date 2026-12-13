import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';
import { AttachmentCategory } from '../../../common/enums';

export class CreateLinkAttachmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @IsOptional()
  @IsEnum(AttachmentCategory)
  category?: AttachmentCategory;

  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(1000)
  fileUrl: string;
}

export class UploadAttachmentsMetaDto {
  @IsOptional()
  @IsEnum(AttachmentCategory)
  category?: AttachmentCategory;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;
}
