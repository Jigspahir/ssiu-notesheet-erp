import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { NotesheetAction, RoleCode } from '../../../common/enums';
import { University, User } from '../../core/entities';
import { Notesheet } from './notesheet.entity';

export interface NotesheetRevisionChangeField {
  field: string;
  label: string;
  before: string | number | boolean | null;
  after: string | number | boolean | null;
}

export interface NotesheetRevisionChangeSummary {
  previousVersion: number;
  newVersion: number;
  changedFields: NotesheetRevisionChangeField[];
}

@Entity({ name: TABLE_NAMES.NOTESHEET_HISTORY })
@Index(['universityId', 'notesheetId', 'actedAt'])
@Index('IDX_notesheet_history_univ_acted_at', ['universityId', 'actedAt'])
@Index('IDX_notesheet_history_notesheet_acted', ['notesheetId', 'actedAt'])
@Index('IDX_notesheet_history_univ_actor_acted', [
  'universityId',
  'actedBy',
  'actedAt',
])
export class NotesheetHistory extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'notesheet_id', type: 'int', unsigned: true })
  notesheetId: number;

  @ManyToOne(() => Notesheet, (notesheet) => notesheet.history, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'notesheet_id' })
  notesheet: Notesheet;

  @Column({ type: 'enum', enum: NotesheetAction })
  action: NotesheetAction;

  @Column({
    name: 'from_role',
    type: 'enum',
    enum: RoleCode,
    nullable: true,
  })
  fromRole: RoleCode | null;

  @Column({
    name: 'to_role',
    type: 'enum',
    enum: RoleCode,
    nullable: true,
  })
  toRole: RoleCode | null;

  @Column({ type: 'int', unsigned: true, default: 1 })
  version: number;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ name: 'change_summary', type: 'json', nullable: true })
  changeSummary: NotesheetRevisionChangeSummary | null;

  @Column({
    name: 'signature_reference',
    type: 'varchar',
    length: 120,
    nullable: true,
  })
  signatureReference: string | null;

  @Index()
  @Column({ name: 'acted_by', type: 'int', unsigned: true })
  actedBy: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'acted_by' })
  actedByUser: User;

  @Column({
    name: 'acted_at',
    type: 'datetime',
    precision: 6,
    default: () => 'CURRENT_TIMESTAMP(6)',
  })
  actedAt: Date;
}
