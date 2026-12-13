import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { DECIMAL_PRECISION, TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { Course } from './course.entity';
import { Department } from './department.entity';
import { Semester } from './semester.entity';
import { University } from './university.entity';

@Entity({ name: TABLE_NAMES.SUBJECTS })
@Index(['universityId', 'code'], { unique: true })
export class Subject extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'department_id', type: 'int', unsigned: true })
  departmentId: number;

  @ManyToOne(() => Department, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'department_id' })
  department: Department;

  @Index()
  @Column({ name: 'course_id', type: 'int', unsigned: true })
  courseId: number;

  @ManyToOne(() => Course, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'course_id' })
  course: Course;

  @Index()
  @Column({ name: 'semester_id', type: 'int', unsigned: true })
  semesterId: number;

  @ManyToOne(() => Semester, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'semester_id' })
  semester: Semester;

  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({
    type: 'decimal',
    precision: DECIMAL_PRECISION.CREDITS.precision,
    scale: DECIMAL_PRECISION.CREDITS.scale,
    default: '4.0',
  })
  credits: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
