import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { SequenceType } from '../../../common/enums';
import { University } from '../../core/entities';

@Entity({ name: TABLE_NAMES.DOCUMENT_SEQUENCES })
@Index(['universityId', 'sequenceType', 'prefix', 'yearMonth'], { unique: true })
export class DocumentSequence extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Column({
    name: 'sequence_type',
    type: 'enum',
    enum: SequenceType,
  })
  sequenceType: SequenceType;

  @Column({ type: 'varchar', length: 80 })
  prefix: string;

  @Column({ name: 'year_month', type: 'varchar', length: 6 })
  yearMonth: string;

  @Column({ name: 'last_number', type: 'int', unsigned: true, default: 0 })
  lastNumber: number;
}
