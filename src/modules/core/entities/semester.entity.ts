import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { Course } from './course.entity';
import { University } from './university.entity';

@Entity({ name: TABLE_NAMES.SEMESTERS })
@Index(['universityId', 'courseId', 'semesterNumber'], { unique: true })
export class Semester extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'course_id', type: 'int', unsigned: true })
  courseId: number;

  @ManyToOne(() => Course, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'course_id' })
  course: Course;

  @Column({ name: 'semester_number', type: 'tinyint', unsigned: true })
  semesterNumber: number;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ name: 'academic_year', type: 'varchar', length: 20, nullable: true })
  academicYear: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
