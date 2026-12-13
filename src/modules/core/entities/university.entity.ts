import { Column, Entity, Index } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTimestampEntity } from '../../../common/entities';

@Entity({ name: TABLE_NAMES.UNIVERSITIES })
export class University extends BaseTimestampEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'short_name', type: 'varchar', length: 100, nullable: true })
  shortName: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  domain: string | null;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
