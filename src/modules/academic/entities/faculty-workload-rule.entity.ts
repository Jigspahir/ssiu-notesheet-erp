import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { University, User } from '../../core/entities';

@Entity({ name: TABLE_NAMES.FACULTY_WORKLOAD_RULES })
@Index('IDX_wl_univ_faculty_active', [
  'universityId',
  'facultyUserId',
  'isDeleted',
  'isActive',
])
export class FacultyWorkloadRule extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Column({ name: 'role_code', type: 'varchar', length: 40, nullable: true })
  roleCode: string | null;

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

  @Column({
    name: 'max_weekly_hours',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 18,
  })
  maxWeeklyHours: string;

  @Column({
    name: 'max_daily_hours',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 6,
  })
  maxDailyHours: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_deleted', type: 'boolean', default: false })
  isDeleted: boolean;
}
