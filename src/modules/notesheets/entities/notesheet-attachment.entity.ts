import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { AttachmentCategory } from '../../../common/enums';
import { University, User } from '../../core/entities';
import { Notesheet } from './notesheet.entity';

@Entity({ name: TABLE_NAMES.NOTESHEET_ATTACHMENTS })
@Index(['universityId', 'notesheetId'])
export class NotesheetAttachment extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'notesheet_id', type: 'int', unsigned: true })
  notesheetId: number;

  @ManyToOne(() => Notesheet, (notesheet) => notesheet.attachments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'notesheet_id' })
  notesheet: Notesheet;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ name: 'file_name', type: 'varchar', length: 255 })
  fileName: string;

  @Column({
    type: 'enum',
    enum: AttachmentCategory,
    default: AttachmentCategory.SUPPORTING_DOCUMENT,
  })
  category: AttachmentCategory;

  @Column({ name: 'file_url', type: 'varchar', length: 1000, nullable: true })
  fileUrl: string | null;

  @Column({ name: 'storage_path', type: 'varchar', length: 500, nullable: true })
  storagePath: string | null;

  @Column({ name: 'mime_type', type: 'varchar', length: 150, nullable: true })
  mimeType: string | null;

  @Column({ name: 'file_size', type: 'int', unsigned: true, nullable: true })
  fileSize: number | null;

  @Index()
  @Column({ name: 'uploaded_by', type: 'int', unsigned: true })
  uploadedBy: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'uploaded_by' })
  uploadedByUser: User;
}
