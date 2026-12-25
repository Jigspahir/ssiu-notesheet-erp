import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { DECIMAL_PRECISION, TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { AcademicSubjectType } from '../../../common/enums';
import { Department, University, User } from '../../core/entities';
import { AcademicBatch } from './academic-batch.entity';

@Entity({ name: TABLE_NAMES.ACADEMIC_SUBJECTS })
@Index('IDX_acad_subj_univ_batch_code', ['universityId', 'batchId', 'code'])
@Index('IDX_acad_subj_univ_faculty', [
  'universityId',
  'facultyUserId',
  'isDeleted',
])
export class AcademicSubject extends BaseTenantEntity {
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
  @Column({ name: 'department_id', type: 'int', unsigned: true, nullable: true })
  departmentId: number | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'department_id' })
  department: Department | null;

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

  @Column({ type: 'varchar', length: 60 })
  code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({
    name: 'subject_type',
    type: 'varchar',
    length: 30,
    default: AcademicSubjectType.THEORY,
  })
  subjectType: AcademicSubjectType;

  @Column({
    type: 'decimal',
    precision: DECIMAL_PRECISION.CREDITS.precision,
    scale: DECIMAL_PRECISION.CREDITS.scale,
    default: '4.0',
  })
  credits: string;

  @Column({ type: 'smallint', unsigned: true, nullable: true })
  semester: number | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_deleted', type: 'boolean', default: false })
  isDeleted: boolean;
}
