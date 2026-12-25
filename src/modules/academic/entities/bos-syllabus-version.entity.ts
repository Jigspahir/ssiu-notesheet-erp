import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { BosSyllabusStatus } from '../../../common/enums';
import { Department, University } from '../../core/entities';
import { AcademicSubject } from './academic-subject.entity';

@Entity({ name: TABLE_NAMES.BOS_SYLLABUS_VERSIONS })
@Index('IDX_bos_univ_subj_status', ['universityId', 'subjectId', 'status', 'isDeleted'])
export class BosSyllabusVersion extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'subject_id', type: 'int', unsigned: true })
  subjectId: number;

  @ManyToOne(() => AcademicSubject, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subject_id' })
  subject: AcademicSubject;

  @Index()
  @Column({
    name: 'department_id',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  departmentId: number | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'department_id' })
  department: Department | null;

  @Column({ name: 'version_code', type: 'varchar', length: 50 })
  versionCode: string;

  @Column({ name: 'effective_academic_year', type: 'varchar', length: 30 })
  effectiveAcademicYear: string;

  @Column({ name: 'syllabus_summary', type: 'text', nullable: true })
  syllabusSummary: string | null;

  @Column({ name: 'document_url', type: 'varchar', length: 500, nullable: true })
  documentUrl: string | null;

  @Column({ name: 'approved_date', type: 'date', nullable: true })
  approvedDate: string | null;

  @Column({ name: 'approved_by_name', type: 'varchar', length: 150, nullable: true })
  approvedByName: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: BosSyllabusStatus.DRAFT,
  })
  status: BosSyllabusStatus;

  @Column({ name: 'is_deleted', type: 'boolean', default: false })
  isDeleted: boolean;
}
