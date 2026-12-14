import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTimestampEntity } from '../../../common/entities';
import { AuditAction } from '../../../common/enums';
import { University } from './university.entity';
import { User } from './user.entity';

@Entity({ name: TABLE_NAMES.AUDIT_LOGS })
@Index(['universityId', 'entityName', 'entityId'])
@Index('IDX_audit_logs_univ_created', ['universityId', 'createdAt'])
@Index('IDX_audit_logs_univ_action_created', [
  'universityId',
  'action',
  'createdAt',
])
@Index('IDX_audit_logs_univ_actor_action_created', [
  'universityId',
  'actorUserId',
  'action',
  'createdAt',
])
export class AuditLog extends BaseTimestampEntity {
  @Index()
  @Column({ name: 'university_id', type: 'int', unsigned: true, nullable: true })
  universityId: number | null;

  @ManyToOne(() => University, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University | null;

  @Index()
  @Column({ name: 'actor_user_id', type: 'int', unsigned: true, nullable: true })
  actorUserId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_user_id' })
  actorUser: User | null;

  @Column({ name: 'entity_name', type: 'varchar', length: 100 })
  entityName: string;

  @Column({ name: 'entity_id', type: 'varchar', length: 64 })
  entityId: string;

  @Column({ type: 'enum', enum: AuditAction })
  action: AuditAction;

  @Column({ name: 'old_values', type: 'json', nullable: true })
  oldValues: Record<string, unknown> | null;

  @Column({ name: 'new_values', type: 'json', nullable: true })
  newValues: Record<string, unknown> | null;

  @Column({ name: 'ip_address', type: 'varchar', length: 45, nullable: true })
  ipAddress: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 500, nullable: true })
  userAgent: string | null;
}
