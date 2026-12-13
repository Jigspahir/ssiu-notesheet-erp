import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTimestampEntity } from '../../../common/entities';
import { RoleCode } from '../../../common/enums';
import { University } from './university.entity';

@Entity({ name: TABLE_NAMES.ROLES })
@Index(['universityId', 'code'], { unique: true })
export class Role extends BaseTimestampEntity {
  @Index()
  @Column({ name: 'university_id', type: 'int', unsigned: true, nullable: true })
  universityId: number | null;

  @ManyToOne(() => University, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University | null;

  @Column({ type: 'enum', enum: RoleCode })
  code: RoleCode;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string | null;

  @Column({ name: 'hierarchy_level', type: 'int', unsigned: true, default: 1 })
  hierarchyLevel: number;

  @Column({ name: 'is_system', type: 'boolean', default: true })
  isSystem: boolean;
}
