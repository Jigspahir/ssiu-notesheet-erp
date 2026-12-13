import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { University } from './university.entity';
import { User } from './user.entity';

@Entity({ name: TABLE_NAMES.NOTIFICATIONS })
@Index(['userId', 'isRead', 'createdAt'])
@Index(['userId', 'createdAt'])
export class Notification {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Index()
  @Column({ name: 'university_id', type: 'int', unsigned: true, nullable: true })
  universityId: number | null;

  @ManyToOne(() => University, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University | null;

  @Index()
  @Column({ name: 'user_id', type: 'int', unsigned: true })
  userId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'varchar', length: 64 })
  type: string;

  @Column({ type: 'varchar', length: 180 })
  title: string;

  @Column({ type: 'varchar', length: 600 })
  message: string;

  @Column({ name: 'target_url', type: 'varchar', length: 255, nullable: true })
  targetUrl: string | null;

  @Column({ name: 'is_read', type: 'boolean', default: false })
  isRead: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 6 })
  createdAt: Date;
}
