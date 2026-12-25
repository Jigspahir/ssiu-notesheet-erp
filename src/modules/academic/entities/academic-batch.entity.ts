import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { Department, University } from '../../core/entities';

@Entity({ name: TABLE_NAMES.ACADEMIC_BATCHES })
@Index('IDX_acad_batches_univ_code', ['universityId', 'code'])
@Index('IDX_acad_batches_univ_dept_active', [
  'universityId',
  'departmentId',
  'isDeleted',
  'isActive',
])
export class AcademicBatch extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'department_id', type: 'int', unsigned: true })
  departmentId: number;

  @ManyToOne(() => Department, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'department_id' })
  department: Department;

  @Index()
  @Column({ name: 'institute_id', type: 'int', unsigned: true, nullable: true })
  instituteId: number | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'institute_id' })
  institute: Department | null;

  @Column({ type: 'varchar', length: 60 })
  code: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({
    name: 'program_name',
    type: 'varchar',
    length: 120,
    nullable: true,
  })
  programName: string | null;

  @Column({ name: 'batch_year', type: 'varchar', length: 30, nullable: true })
  batchYear: string | null;

  @Column({ type: 'smallint', unsigned: true, nullable: true })
  semester: number | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  division: string | null;

  @Column({
    name: 'academic_year',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  academicYear: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_deleted', type: 'boolean', default: false })
  isDeleted: boolean;
}
