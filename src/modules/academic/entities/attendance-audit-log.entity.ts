import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { University, User } from '../../core/entities';
import { AcademicBatch } from './academic-batch.entity';
import { AcademicSubject } from './academic-subject.entity';

@Entity({ name: TABLE_NAMES.ATTENDANCE_AUDIT_LOGS })
@Index('IDX_att_audit_univ_subj_date', [
  'universityId',
  'subjectId',
  'attendanceDate',
  'isDeleted',
])
export class AttendanceAuditLog extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'batch_id', type: 'int', unsigned: true })
  batchId: number;

  @ManyToOne(() => AcademicBatch, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'batch_id' })
  batch: AcademicBatch;

  @Index()
  @Column({ name: 'subject_id', type: 'int', unsigned: true })
  subjectId: number;

  @ManyToOne(() => AcademicSubject, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subject_id' })
  subject: AcademicSubject;

  @Column({ name: 'attendance_date', type: 'date' })
  attendanceDate: string;

  @Column({
    name: 'session_slot',
    type: 'varchar',
    length: 40,
    default: 'LECTURE',
  })
  sessionSlot: string;

  @Index()
  @Column({ name: 'actor_user_id', type: 'int', unsigned: true })
  actorUserId: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_user_id' })
  actorUser: User;

  @Column({ type: 'varchar', length: 40 })
  action: string;

  @Column({ name: 'is_extra_lecture', type: 'boolean', default: false })
  isExtraLecture: boolean;

  @Column({ name: 'extra_reason', type: 'varchar', length: 255, nullable: true })
  extraReason: string | null;

  @Column({ name: 'total_students', type: 'int', unsigned: true, default: 0 })
  totalStudents: number;

  @Column({ name: 'present_count', type: 'int', unsigned: true, default: 0 })
  presentCount: number;

  @Column({ name: 'absent_count', type: 'int', unsigned: true, default: 0 })
  absentCount: number;

  @Column({ name: 'od_count', type: 'int', unsigned: true, default: 0 })
  odCount: number;

  @Column({ name: 'details_json', type: 'text', nullable: true })
  detailsJson: string | null;

  @Column({ name: 'is_deleted', type: 'boolean', default: false })
  isDeleted: boolean;
}
