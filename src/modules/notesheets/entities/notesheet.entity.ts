import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { DECIMAL_PRECISION, TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import {
  BudgetStatus,
  NotesheetPaymentStatus,
  NotesheetPriority,
  NotesheetRoutingMode,
  NotesheetStatus,
  NotesheetType,
  NotesheetVisibility,
  RoleCode,
} from '../../../common/enums';
import { Department, University, User } from '../../core/entities';
import { NotesheetAttachment } from './notesheet-attachment.entity';
import { NotesheetHistory } from './notesheet-history.entity';
import { NotesheetItem } from './notesheet-item.entity';

export interface FundTransferDetails {
  beneficiaryName?: string | null;
  accountNumber?: string | null;
  accountType?: 'SB' | 'CB' | null;
  bankBranchName?: string | null;
  ifscCode?: string | null;
  purpose?: string | null;
  concernedPersonContact?: string | null;
  policyRateReference?: string | null;
}

@Entity({ name: TABLE_NAMES.NOTESHEETS })
@Index(['universityId', 'outwardNumber'], { unique: true })
@Index(['universityId', 'inwardNumber'], { unique: true })
@Index(['universityId', 'verificationCode'], { unique: true })
@Index(['universityId', 'status', 'currentStepRole'])
@Index(['universityId', 'initiatorUserId'])
@Index('IDX_notesheets_univ_updated', ['universityId', 'updatedAt'])
@Index('IDX_notesheets_univ_dept_updated', [
  'universityId',
  'departmentId',
  'updatedAt',
])
@Index('IDX_notesheets_univ_inst_updated', [
  'universityId',
  'instituteId',
  'updatedAt',
])
@Index('IDX_notesheets_univ_step_status', [
  'universityId',
  'currentStepRole',
  'status',
  'updatedAt',
])
@Index('IDX_notesheets_univ_status_created', [
  'universityId',
  'status',
  'createdAt',
])
export class Notesheet extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Column({ name: 'outward_number', type: 'varchar', length: 120, nullable: true })
  outwardNumber: string | null;

  @Column({ name: 'inward_number', type: 'varchar', length: 120, nullable: true })
  inwardNumber: string | null;

  @Column({ type: 'int', unsigned: true, default: 1 })
  version: number;

  @Index()
  @Column({ name: 'institute_id', type: 'int', unsigned: true, nullable: true })
  instituteId: number | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'institute_id' })
  institute: Department | null;

  @Index()
  @Column({ name: 'department_id', type: 'int', unsigned: true })
  departmentId: number;

  @ManyToOne(() => Department, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'department_id' })
  department: Department;

  @Index()
  @Column({ name: 'target_unit_id', type: 'int', unsigned: true, nullable: true })
  targetUnitId: number | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'target_unit_id' })
  targetUnit: Department | null;

  @Index()
  @Column({ name: 'co_initiator_user_id', type: 'int', unsigned: true, nullable: true })
  coInitiatorUserId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'co_initiator_user_id' })
  coInitiatorUser: User | null;

  @Column({
    name: 'routing_mode',
    type: 'enum',
    enum: NotesheetRoutingMode,
    default: NotesheetRoutingMode.STANDARD,
  })
  routingMode: NotesheetRoutingMode;

  @Column({
    name: 'notesheet_type',
    type: 'enum',
    enum: NotesheetType,
    default: NotesheetType.ACADEMIC,
  })
  notesheetType: NotesheetType;

  @Column({ type: 'varchar', length: 500 })
  subject: string;

  @Column({
    type: 'enum',
    enum: NotesheetPriority,
    default: NotesheetPriority.NORMAL,
  })
  priority: NotesheetPriority;

  @Column({
    type: 'enum',
    enum: NotesheetVisibility,
    default: NotesheetVisibility.NORMAL,
  })
  visibility: NotesheetVisibility;

  @Column({ name: 'required_by_date', type: 'date', nullable: true })
  requiredByDate: string | null;

  @Column({ name: 'workflow_due_date', type: 'date', nullable: true })
  workflowDueDate: string | null;

  @Column({ name: 'reference_no', type: 'varchar', length: 150, nullable: true })
  referenceNo: string | null;

  @Index()
  @Column({
    name: 'related_notesheet_id',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  relatedNotesheetId: number | null;

  @ManyToOne(() => Notesheet, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'related_notesheet_id' })
  relatedNotesheet: Notesheet | null;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'detailed_justification', type: 'longtext' })
  detailedJustification: string;

  @Column({ name: 'requested_action', type: 'varchar', length: 500, nullable: true })
  requestedAction: string | null;

  @Column({ name: 'routing_notes', type: 'text', nullable: true })
  routingNotes: string | null;

  @Column({ name: 'attachment_url', type: 'varchar', length: 1000, nullable: true })
  attachmentUrl: string | null;

  @Column({ name: 'attachment_title', type: 'varchar', length: 255, nullable: true })
  attachmentTitle: string | null;

  @Column({ name: 'has_financial_expenditure', type: 'boolean', default: false })
  hasFinancialExpenditure: boolean;

  @Column({
    name: 'requested_amount',
    type: 'decimal',
    precision: DECIMAL_PRECISION.MONEY.precision,
    scale: DECIMAL_PRECISION.MONEY.scale,
    nullable: true,
  })
  requestedAmount: string | null;

  @Column({
    name: 'sanctioned_amount',
    type: 'decimal',
    precision: DECIMAL_PRECISION.MONEY.precision,
    scale: DECIMAL_PRECISION.MONEY.scale,
    nullable: true,
  })
  sanctionedAmount: string | null;

  @Column({ name: 'budget_head', type: 'varchar', length: 150, nullable: true })
  budgetHead: string | null;

  @Column({ name: 'expense_category', type: 'varchar', length: 150, nullable: true })
  expenseCategory: string | null;

  @Column({ name: 'expense_purpose', type: 'varchar', length: 500, nullable: true })
  expensePurpose: string | null;

  @Column({ name: 'payee_name', type: 'varchar', length: 200, nullable: true })
  payeeName: string | null;

  @Column({
    name: 'budget_status',
    type: 'enum',
    enum: BudgetStatus,
    default: BudgetStatus.NOT_APPLICABLE,
  })
  budgetStatus: BudgetStatus;

  @Index()
  @Column({
    name: 'payment_status',
    type: 'enum',
    enum: NotesheetPaymentStatus,
    default: NotesheetPaymentStatus.NOT_APPLICABLE,
  })
  paymentStatus: NotesheetPaymentStatus;

  @Column({ name: 'payment_reference', type: 'varchar', length: 150, nullable: true })
  paymentReference: string | null;

  @Column({ name: 'paid_at', type: 'datetime', nullable: true })
  paidAt: Date | null;

  @Column({ name: 'paid_by_user_id', type: 'int', unsigned: true, nullable: true })
  paidByUserId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'paid_by_user_id' })
  paidByUser: User | null;

  @Column({ name: 'fund_transfer_details', type: 'json', nullable: true })
  fundTransferDetails: FundTransferDetails | null;

  @Column({
    type: 'enum',
    enum: NotesheetStatus,
    default: NotesheetStatus.DRAFT,
  })
  status: NotesheetStatus;

  @Column({
    name: 'current_step_role',
    type: 'enum',
    enum: RoleCode,
    nullable: true,
  })
  currentStepRole: RoleCode | null;

  @Column({ name: 'initiator_user_id', type: 'int', unsigned: true })
  initiatorUserId: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'initiator_user_id' })
  initiatorUser: User;

  @Column({ name: 'verification_code', type: 'varchar', length: 120, nullable: true })
  verificationCode: string | null;

  @Column({ name: 'submitted_at', type: 'datetime', nullable: true })
  submittedAt: Date | null;

  @Column({ name: 'completed_at', type: 'datetime', nullable: true })
  completedAt: Date | null;

  @OneToMany(() => NotesheetItem, (item) => item.notesheet, { cascade: true })
  items: NotesheetItem[];

  @OneToMany(() => NotesheetAttachment, (attachment) => attachment.notesheet, {
    cascade: true,
  })
  attachments: NotesheetAttachment[];

  @OneToMany(() => NotesheetHistory, (history) => history.notesheet, {
    cascade: true,
  })
  history: NotesheetHistory[];
}
