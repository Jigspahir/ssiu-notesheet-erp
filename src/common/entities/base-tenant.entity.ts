import { Column, Index } from 'typeorm';
import { BaseTimestampEntity } from './base-timestamp.entity';

export abstract class BaseTenantEntity extends BaseTimestampEntity {
  @Index()
  @Column({ name: 'university_id', type: 'int', unsigned: true })
  universityId: number;
}
