import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { AccessScope } from '../../../common/enums';
import type { UserModulePermissions } from '../../../common/utils';
import { Department } from './department.entity';
import { Role } from './role.entity';
import { University } from './university.entity';

@Entity({ name: TABLE_NAMES.USERS })
@Index(['universityId', 'email'], { unique: true })
@Index(['universityId', 'employeeCode'], { unique: true })
@Index(['universityId', 'enrollmentNo'], { unique: true })
@Index('IDX_users_univ_role_active', ['universityId', 'roleId', 'isActive'])
@Index('IDX_users_univ_active_created', [
  'universityId',
  'isActive',
  'createdAt',
])
export class User extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'role_id', type: 'int', unsigned: true })
  roleId: number;

  @ManyToOne(() => Role, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'role_id' })
  role: Role;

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
  @Column({ name: 'office_id', type: 'int', unsigned: true, nullable: true })
  officeId: number | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'office_id' })
  office: Department | null;

  @Column({
    name: 'access_scope',
    type: 'enum',
    enum: AccessScope,
    nullable: true,
  })
  accessScope: AccessScope | null;

  @Column({ type: 'json', nullable: true })
  permissions: UserModulePermissions | null;

  @Column({ name: 'assignment_effective_from', type: 'datetime', nullable: true })
  assignmentEffectiveFrom: Date | null;

  @Column({ name: 'can_view_prior_history', type: 'boolean', default: false })
  canViewPriorHistory: boolean;

  @Column({ name: 'can_route_direct_registrar', type: 'boolean', default: false })
  canRouteDirectRegistrar: boolean;

  @Column({ name: 'employee_code', type: 'varchar', length: 50, nullable: true })
  employeeCode: string | null;

  @Column({ name: 'full_name', type: 'varchar', length: 150 })
  fullName: string;

  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255, select: false })
  passwordHash: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  designation: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  @Column({ name: 'mobile_number', type: 'varchar', length: 30, nullable: true })
  mobileNumber: string | null;

  @Column({ name: 'photo_url', type: 'varchar', length: 500, nullable: true })
  photoUrl: string | null;

  @Column({ name: 'enrollment_no', type: 'varchar', length: 50, nullable: true })
  enrollmentNo: string | null;

  @Column({ type: 'smallint', unsigned: true, nullable: true })
  semester: number | null;

  @Column({ name: 'batch_year', type: 'varchar', length: 20, nullable: true })
  batchYear: string | null;

  @Index()
  @Column({ name: 'counselor_id', type: 'int', unsigned: true, nullable: true })
  counselorId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'counselor_id' })
  counselor: User | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  program: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  gender: string | null;

  @Column({ name: 'blood_group', type: 'varchar', length: 15, nullable: true })
  bloodGroup: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_super_admin', type: 'boolean', default: false })
  isSuperAdmin: boolean;

  @Column({ name: 'last_login_at', type: 'datetime', nullable: true })
  lastLoginAt: Date | null;
}
