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
  PENDING = 'PENDING',
  IN_REVIEW = 'IN_REVIEW',
  RESOLVED = 'RESOLVED',
  REJECTED = 'REJECTED',
}

@Entity({ name: TABLE_NAMES.PROFILE_CHANGE_REQUESTS })
@Index(['universityId', 'userId', 'createdAt'])
@Index(['universityId', 'status', 'createdAt'])
export class ProfileChangeRequest {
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

  @Column({
    name: 'request_category',
    type: 'enum',
    enum: ProfileChangeRequestCategory,
  })
  requestCategory: ProfileChangeRequestCategory;

  @Column({ name: 'requested_details', type: 'text' })
  requestedDetails: string;

  @Column({ type: 'text' })
  reason: string;

  @Column({
    type: 'enum',
    enum: ProfileChangeRequestStatus,
    default: ProfileChangeRequestStatus.PENDING,
  })
  status: ProfileChangeRequestStatus;

  @Column({ name: 'admin_notes', type: 'varchar', length: 500, nullable: true })
  adminNotes: string | null;

  @Column({ name: 'reviewed_by', type: 'int', unsigned: true, nullable: true })
  reviewedBy: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewed_by' })
  reviewedByUser: User | null;

  @Column({ name: 'reviewed_at', type: 'datetime', nullable: true })
  reviewedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 6 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 6 })
  updatedAt: Date;
}
