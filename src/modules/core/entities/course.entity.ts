import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { Department } from './department.entity';
import { University } from './university.entity';

@Entity({ name: TABLE_NAMES.COURSES })
@Index(['universityId', 'code'], { unique: true })
export class Course extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'department_id', type: 'int', unsigned: true })
  departmentId: number;

  @ManyToOne(() => Department, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'department_id' })
  department: Department;

  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'duration_years', type: 'tinyint', unsigned: true, default: 4 })
  durationYears: number;

  @Column({ name: 'total_semesters', type: 'tinyint', unsigned: true, default: 8 })
  totalSemesters: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
