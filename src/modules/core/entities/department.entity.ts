import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { DepartmentType } from '../../../common/enums';
import { University } from './university.entity';

@Entity({ name: TABLE_NAMES.DEPARTMENTS })
@Index(['universityId', 'code'], { unique: true })
@Index('IDX_departments_univ_active_type', ['universityId', 'isActive', 'type'])
export class Department extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'parent_id', type: 'int', unsigned: true, nullable: true })
  parentId: number | null;

  @ManyToOne(() => Department, (department) => department.children, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'parent_id' })
  parent: Department | null;

  @OneToMany(() => Department, (department) => department.parent)
  children: Department[];

  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({
    type: 'enum',
    enum: DepartmentType,
    default: DepartmentType.DEPARTMENT,
  })
  type: DepartmentType;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'allow_direct_registrar', type: 'boolean', default: false })
  allowDirectRegistrar: boolean;
}
