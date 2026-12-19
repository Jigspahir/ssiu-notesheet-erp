import { Column, Entity, Index } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTimestampEntity } from '../../../common/entities';
import {
  BillingCycle,
  SubscriptionPaymentStatus,
  SubscriptionPlan,
} from '../../../common/enums';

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

  @Column({
    name: 'plan_name',
    type: 'varchar',
    length: 30,
    default: SubscriptionPlan.TRIAL,
  })
  planName: SubscriptionPlan;

  @Column({ name: 'max_users', type: 'int', unsigned: true, default: 100 })
  maxUsers: number;

  @Column({
    name: 'billing_cycle',
    type: 'varchar',
    length: 20,
    default: BillingCycle.ANNUAL,
  })
  billingCycle: BillingCycle;

  @Column({
    name: 'annual_amount',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: '0.00',
  })
  annualAmount: string;

  @Column({ name: 'subscription_start_date', type: 'date', nullable: true })
  subscriptionStartDate: string | null;

  @Column({ name: 'subscription_end_date', type: 'date', nullable: true })
  subscriptionEndDate: string | null;

  @Column({
    name: 'payment_status',
    type: 'varchar',
    length: 20,
    default: SubscriptionPaymentStatus.TRIAL,
  })
  paymentStatus: SubscriptionPaymentStatus;

  @Column({
    name: 'auto_suspend_on_expiry',
    type: 'boolean',
    default: false,
  })
  autoSuspendOnExpiry: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
