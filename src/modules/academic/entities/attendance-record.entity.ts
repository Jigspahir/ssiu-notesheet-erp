import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { AttendanceStatus } from '../../../common/enums';
import { University, User } from '../../core/entities';
import { AcademicBatch } from './academic-batch.entity';
import { AcademicSubject } from './academic-subject.entity';

@Entity({ name: TABLE_NAMES.ATTENDANCE_RECORDS })
@Index(
  'UQ_att_session_student',
  ['universityId', 'subjectId', 'studentUserId', 'attendanceDate', 'sessionSlot'],
  { unique: true },
)
@Index('IDX_att_univ_subj_stu_date_slot', [
  'universityId',
  'subjectId',
  'studentUserId',
  'attendanceDate',
  'sessionSlot',
])
@Index('IDX_att_univ_stu_deleted', [
  'universityId',
  'studentUserId',
  'isDeleted',
])
@Index('IDX_att_univ_subj_date', [
  'universityId',
  'subjectId',
  'attendanceDate',
  'isDeleted',
])
export class AttendanceRecord extends BaseTenantEntity {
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

  @Index()
  @Column({ name: 'student_user_id', type: 'int', unsigned: true })
  studentUserId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_user_id' })
  studentUser: User;

  @Index()
  @Column({ name: 'marked_by_user_id', type: 'int', unsigned: true })
  markedByUserId: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'marked_by_user_id' })
  markedByUser: User;

  @Column({ name: 'attendance_date', type: 'date' })
  attendanceDate: string;

  @Column({
    name: 'session_slot',
    type: 'varchar',
    length: 40,
    default: 'LECTURE',
  })
  sessionSlot: string;

  @Column({
    type: 'enum',
    enum: AttendanceStatus,
    default: AttendanceStatus.PRESENT,
  })
  status: AttendanceStatus;

  @Column({ type: 'varchar', length: 255, nullable: true })
  remarks: string | null;

  @Column({ name: 'is_extra_lecture', type: 'boolean', default: false })
  isExtraLecture: boolean;

  @Column({ name: 'extra_reason', type: 'varchar', length: 255, nullable: true })
  extraReason: string | null;

  @Column({ name: 'is_deleted', type: 'boolean', default: false })
  isDeleted: boolean;
}
