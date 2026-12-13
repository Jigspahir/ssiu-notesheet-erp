import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { AccessScope, RoleCode } from '../../../common/enums';
import type { UserModulePermissions } from '../../../common/utils';
import { University } from './university.entity';
import { User } from './user.entity';

@Entity({ name: TABLE_NAMES.USER_ASSIGNMENT_HISTORY })
@Index(['universityId', 'userId', 'effectiveFrom'])
export class UserAssignmentHistory {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Index()
  @Column({ name: 'university_id', type: 'int', unsigned: true })
  universityId: number;

  @ManyToOne(() => University, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'user_id', type: 'int', unsigned: true })
  userId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'changed_by', type: 'int', unsigned: true, nullable: true })
  changedBy: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'changed_by' })
  changedByUser: User | null;

  @Column({ name: 'old_role_id', type: 'int', unsigned: true, nullable: true })
  oldRoleId: number | null;

  @Column({ name: 'new_role_id', type: 'int', unsigned: true, nullable: true })
  newRoleId: number | null;

  @Column({
    name: 'old_role_code',
    type: 'enum',
    enum: RoleCode,
    nullable: true,
  })
  oldRoleCode: RoleCode | null;

  @Column({
    name: 'new_role_code',
    type: 'enum',
    enum: RoleCode,
    nullable: true,
  })
  newRoleCode: RoleCode | null;

  @Column({
    name: 'old_access_scope',
    type: 'enum',
    enum: AccessScope,
    nullable: true,
  })
  oldAccessScope: AccessScope | null;

  @Column({
    name: 'new_access_scope',
    type: 'enum',
    enum: AccessScope,
    nullable: true,
  })
  newAccessScope: AccessScope | null;

  @Column({ name: 'old_institute_id', type: 'int', unsigned: true, nullable: true })
  oldInstituteId: number | null;

  @Column({ name: 'new_institute_id', type: 'int', unsigned: true, nullable: true })
  newInstituteId: number | null;

  @Column({ name: 'old_department_id', type: 'int', unsigned: true, nullable: true })
  oldDepartmentId: number | null;

  @Column({ name: 'new_department_id', type: 'int', unsigned: true, nullable: true })
  newDepartmentId: number | null;

  @Column({ name: 'old_office_id', type: 'int', unsigned: true, nullable: true })
  oldOfficeId: number | null;

  @Column({ name: 'new_office_id', type: 'int', unsigned: true, nullable: true })
  newOfficeId: number | null;

  @Column({ name: 'old_permissions', type: 'json', nullable: true })
  oldPermissions: UserModulePermissions | null;

  @Column({ name: 'new_permissions', type: 'json', nullable: true })
  newPermissions: UserModulePermissions | null;

  @Column({ name: 'effective_from', type: 'datetime' })
  effectiveFrom: Date;

  @Column({ type: 'varchar', length: 255, nullable: true })
  reason: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 6 })
  createdAt: Date;
}
