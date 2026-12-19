import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { NotesheetType } from '../../../common/enums';
import { University } from './university.entity';

@Entity({ name: TABLE_NAMES.NOTESHEET_CATEGORIES })
@Index(['universityId', 'code'], { unique: true })
@Index('IDX_ns_categories_univ_active', ['universityId', 'isActive', 'sortOrder'])
export class NotesheetCategory extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Column({ type: 'varchar', length: 60 })
  code: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({
    name: 'notesheet_type',
    type: 'varchar',
    length: 50,
    default: NotesheetType.GENERAL,
  })
  notesheetType: NotesheetType;

  @Column({ name: 'sort_order', type: 'int', unsigned: true, default: 0 })
  sortOrder: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
