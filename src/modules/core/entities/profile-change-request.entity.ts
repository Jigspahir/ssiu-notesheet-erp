import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { University } from './university.entity';
import { User } from './user.entity';

export enum ProfileChangeRequestCategory {
  PERSONAL_DETAILS = 'PERSONAL_DETAILS',
  ORGANIZATIONAL_UNIT = 'ORGANIZATIONAL_UNIT',
  ROLE_SCOPE = 'ROLE_SCOPE',
  CONTACT_INFO = 'CONTACT_INFO',
  OTHER = 'OTHER',
}

export enum ProfileChangeRequestStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  REJECTED = 'REJECTED',
}

@Entity({ name: TABLE_NAMES.PROFILE_CHANGE_REQUESTS })
@Index(['universityId', 'ticketCode'], { unique: true })
@Index(['universityId', 'userId', 'createdAt'])
@Index(['universityId', 'status', 'createdAt'])
@Index(['universityId', 'assignedToUserId', 'status'])
export class ProfileChangeRequest {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Index()
  @Column({ name: 'university_id', type: 'int', unsigned: true })
  universityId: number;

  @ManyToOne(() => University, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Column({ name: 'ticket_code', type: 'varchar', length: 32 })
  ticketCode: string;

  @Index()
  @Column({ name: 'user_id', type: 'int', unsigned: true })
  userId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({
    name: 'request_category',
    type: 'varchar',
    length: 100,
    default: ProfileChangeRequestCategory.OTHER,
  })
  requestCategory: string;

  @Column({ name: 'requested_details', type: 'text', nullable: true })
  requestedDetails: string | null;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({
    type: 'enum',
    enum: ProfileChangeRequestStatus,
    default: ProfileChangeRequestStatus.OPEN,
  })
  status: ProfileChangeRequestStatus;

  @Column({
    name: 'assigned_to_user_id',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  assignedToUserId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_to_user_id' })
  assignedToUser: User | null;

  @Column({ name: 'resolution_note', type: 'varchar', length: 500, nullable: true })
  resolutionNote: string | null;

  @Column({ name: 'admin_notes', type: 'varchar', length: 500, nullable: true })
  adminNotes: string | null;

  @Column({ name: 'reviewed_by', type: 'int', unsigned: true, nullable: true })
  reviewedBy: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewed_by' })
  reviewedByUser: User | null;

  @Column({ name: 'assigned_at', type: 'datetime', nullable: true })
  assignedAt: Date | null;

  @Column({ name: 'resolved_at', type: 'datetime', nullable: true })
  resolvedAt: Date | null;

  @Column({ name: 'reviewed_at', type: 'datetime', nullable: true })
  reviewedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 6 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 6 })
  updatedAt: Date;
}
