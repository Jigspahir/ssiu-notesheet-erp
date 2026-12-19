import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { DECIMAL_PRECISION, TABLE_NAMES } from '../../../common/constants';
import { BaseTimestampEntity } from '../../../common/entities';
import {
  BillingCycle,
  SubscriptionPaymentStatus,
  SubscriptionPlan,
} from '../../../common/enums';
import { University } from './university.entity';

@Entity({ name: TABLE_NAMES.SAAS_INVOICES })
@Index('IDX_saas_invoices_univ_created', ['universityId', 'createdAt'])
export class SaasInvoice extends BaseTimestampEntity {
  @Index()
  @Column({ name: 'university_id', type: 'int', unsigned: true })
  universityId: number;

  @ManyToOne(() => University, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index({ unique: true })
  @Column({ name: 'invoice_number', type: 'varchar', length: 64 })
  invoiceNumber: string;

  @Column({ name: 'plan_name', type: 'varchar', length: 30 })
  planName: SubscriptionPlan;

  @Column({ name: 'max_users', type: 'int', unsigned: true, nullable: true })
  maxUsers: number | null;

  @Column({ name: 'billing_cycle', type: 'varchar', length: 30 })
  billingCycle: BillingCycle | string;

  @Column({
    type: 'decimal',
    precision: DECIMAL_PRECISION.MONEY.precision,
    scale: DECIMAL_PRECISION.MONEY.scale,
    default: '0.00',
  })
  amount: string;

  @Column({
    name: 'payment_status',
    type: 'varchar',
    length: 20,
    default: SubscriptionPaymentStatus.PAID,
  })
  paymentStatus: SubscriptionPaymentStatus;

  @Column({
    name: 'payment_method',
    type: 'varchar',
    length: 60,
    nullable: true,
  })
  paymentMethod: string | null;

  @Column({
    name: 'transaction_reference',
    type: 'varchar',
    length: 150,
    nullable: true,
  })
  transactionReference: string | null;

  @Column({ name: 'paid_at', type: 'datetime', nullable: true })
  paidAt: Date | null;

  @Column({ name: 'period_start', type: 'date', nullable: true })
  periodStart: string | null;

  @Column({ name: 'period_end', type: 'date', nullable: true })
  periodEnd: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  notes: string | null;

  @Column({
    name: 'recorded_by_user_id',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  recordedByUserId: number | null;
}
