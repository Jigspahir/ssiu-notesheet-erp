import { Column, Entity, Index } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTimestampEntity } from '../../../common/entities';

@Entity({ name: TABLE_NAMES.UNIVERSITIES })
export class University extends BaseTimestampEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 80 })
  slug: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'short_name', type: 'varchar', length: 100, nullable: true })
  shortName: string | null;

  @Column({ name: 'logo_url', type: 'varchar', length: 500, nullable: true })
  logoUrl: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  tagline: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  domain: string | null;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  @Column({ name: 'allow_self_password_change', type: 'boolean', default: true })
  allowSelfPasswordChange: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
