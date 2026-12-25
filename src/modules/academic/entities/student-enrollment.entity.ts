import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { StudentEnrollmentStatus } from '../../../common/enums';
import { University, User } from '../../core/entities';
import { AcademicBatch } from './academic-batch.entity';

@Entity({ name: TABLE_NAMES.STUDENT_ENROLLMENTS })
@Index('IDX_stu_enroll_univ_batch_stu', [
  'universityId',
  'batchId',
  'studentUserId',
])
@Index('IDX_stu_enroll_univ_stu', ['universityId', 'studentUserId', 'isDeleted'])
export class StudentEnrollment extends BaseTenantEntity {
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
  @Column({ name: 'student_user_id', type: 'int', unsigned: true })
  studentUserId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_user_id' })
  studentUser: User;

  @Index()
  @Column({ name: 'mentor_user_id', type: 'int', unsigned: true, nullable: true })
  mentorUserId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'mentor_user_id' })
  mentorUser: User | null;

  @Column({ name: 'enrollment_no', type: 'varchar', length: 50 })
  enrollmentNo: string;

  @Column({ name: 'roll_no', type: 'varchar', length: 30, nullable: true })
  rollNo: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: StudentEnrollmentStatus.ACTIVE,
  })
  status: StudentEnrollmentStatus;

  @Column({ name: 'is_deleted', type: 'boolean', default: false })
  isDeleted: boolean;
}
