import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { ExtraLectureApprovalStatus } from '../../../common/enums';
import { Department, University, User } from '../../core/entities';
import { AcademicBatch } from './academic-batch.entity';
import { AcademicSubject } from './academic-subject.entity';

@Entity({ name: TABLE_NAMES.ATTENDANCE_OVERRIDE_REQUESTS })
@Index('IDX_att_ovr_univ_status_dept', [
  'universityId',
  'status',
  'departmentId',
  'isDeleted',
])
@Index('IDX_att_ovr_univ_status_inst', [
  'universityId',
  'status',
  'instituteId',
  'isDeleted',
])
@Index('IDX_att_ovr_univ_subj_date', [
  'universityId',
  'subjectId',
  'attendanceDate',
  'sessionSlot',
  'isDeleted',
])
export class ExtraLectureRequest extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'institute_id', type: 'int', unsigned: true, nullable: true })
  instituteId: number | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'institute_id' })
  institute: Department | null;

  @Index()
  @Column({ name: 'department_id', type: 'int', unsigned: true, nullable: true })
  departmentId: number | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'department_id' })
  department: Department | null;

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

  @Column({ name: 'timetable_id', type: 'int', unsigned: true, nullable: true })
  timetableId: number | null;

  @Index()
  @Column({ name: 'requested_by', type: 'int', unsigned: true })
  facultyUserId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'requested_by' })
  facultyUser: User;

  @Column({ name: 'lecture_date', type: 'date' })
  attendanceDate: string;

  @Column({
    name: 'session_type',
    type: 'varchar',
    length: 30,
    default: 'LECTURE',
  })
  sessionSlot: string;

  @Column({ name: 'override_reason', type: 'text' })
  reason: string;

  @Column({ name: 'attendance_payload', type: 'json' })
  attendancePayload: Array<{
    studentUserId: number;
    status: string;
    remarks?: string | null;
  }>;

  @Column({
    name: 'approval_status',
    type: 'varchar',
    length: 25,
    default: ExtraLectureApprovalStatus.PENDING_HOD,
  })
  status: ExtraLectureApprovalStatus;

  @Column({ name: 'hod_action_by', type: 'int', unsigned: true, nullable: true })
  hodUserId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'hod_action_by' })
  hodUser: User | null;

  @Column({ name: 'hod_remarks', type: 'varchar', length: 255, nullable: true })
  hodRemarks: string | null;

  @Column({ name: 'hod_action_at', type: 'datetime', precision: 6, nullable: true })
  hodReviewedAt: Date | null;

  @Column({ name: 'hoi_action_by', type: 'int', unsigned: true, nullable: true })
  hoiUserId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'hoi_action_by' })
  hoiUser: User | null;

  @Column({ name: 'hoi_remarks', type: 'varchar', length: 255, nullable: true })
  hoiRemarks: string | null;

  @Column({ name: 'hoi_action_at', type: 'datetime', precision: 6, nullable: true })
  hoiReviewedAt: Date | null;

  @Column({ name: 'is_deleted', type: 'boolean', default: false })
  isDeleted: boolean;
}
