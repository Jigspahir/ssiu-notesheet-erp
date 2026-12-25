import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import {
  AcademicDayOfWeek,
  AcademicSessionType,
  TimetableStatus,
} from '../../../common/enums';
import { University, User } from '../../core/entities';
import { AcademicBatch } from './academic-batch.entity';
import { AcademicSubject } from './academic-subject.entity';

@Entity({ name: TABLE_NAMES.ACADEMIC_TIMETABLE })
@Index('IDX_acad_tt_univ_batch_day', [
  'universityId',
  'batchId',
  'dayOfWeek',
  'isDeleted',
])
@Index('IDX_acad_tt_univ_faculty', [
  'universityId',
  'facultyUserId',
  'isDeleted',
])
@Index('IDX_acad_tt_univ_status_ver', [
  'universityId',
  'batchId',
  'status',
  'version',
  'isDeleted',
])
export class AcademicTimetable extends BaseTenantEntity {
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
  @Column({
    name: 'faculty_user_id',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  facultyUserId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'faculty_user_id' })
  facultyUser: User | null;

  @Column({ name: 'day_of_week', type: 'varchar', length: 15 })
  dayOfWeek: AcademicDayOfWeek;

  @Column({ name: 'start_time', type: 'varchar', length: 10 })
  startTime: string;

  @Column({ name: 'end_time', type: 'varchar', length: 10 })
  endTime: string;

  @Column({ name: 'room_no', type: 'varchar', length: 60, nullable: true })
  roomNo: string | null;

  @Column({ name: 'room_code', type: 'varchar', length: 60, nullable: true })
  roomCode: string | null;

  @Column({
    name: 'session_type',
    type: 'varchar',
    length: 30,
    default: AcademicSessionType.LECTURE,
  })
  sessionType: AcademicSessionType;

  @Column({
    name: 'slot_type',
    type: 'varchar',
    length: 30,
    default: AcademicSessionType.LECTURE,
  })
  slotType: AcademicSessionType;

  @Column({ name: 'version', type: 'int', unsigned: true, default: 1 })
  version: number;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 20,
    default: TimetableStatus.PUBLISHED,
  })
  status: TimetableStatus;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_deleted', type: 'boolean', default: false })
  isDeleted: boolean;
}
