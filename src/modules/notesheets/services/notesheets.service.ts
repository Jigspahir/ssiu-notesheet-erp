import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Brackets,
  DataSource,
  EntityManager,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import {
  ACTIVE_REVIEW_STATUSES,
  EDITABLE_NOTESHEET_STATUSES,
  TABLE_NAMES,
  TERMINAL_NOTESHEET_STATUSES,
} from '../../../common/constants';
import {
  AccessScope,
  AuditAction,
  BudgetStatus,
  DepartmentType,
  NotesheetAction,
  NotesheetItemType,
  NotesheetPaymentStatus,
  NotesheetPriority,
  NotesheetRoutingMode,
  NotesheetStatus,
  NotesheetType,
  NotesheetVisibility,
  RoleCode,
  SequenceType,
  WorkflowAction,
} from '../../../common/enums';
import {
  AuthenticatedUser,
  RequestMeta,
  TenantScope,
} from '../../../common/interfaces';
import {
  assertEntityEffectiveFrom,
  assertEntityInScope,
  assertNotesheetScopeAccess,
  buildScopedFilter,
  escapeLikePattern,
  resolveTenantScope,
} from '../../../common/utils';
import { AuditService } from '../../audit-logs';
import { NotificationsService } from '../../notifications';
import {
  Department,
  University,
  User,
  UserAssignmentHistory,
} from '../../core/entities';
import {
  CreateNotesheetDto,
  CreateNotesheetItemDto,
  FundTransferDetailsDto,
  ListNotesheetsQueryDto,
  RecordPaymentDto,
  RecordRoInwardDto,
  UpdateNotesheetDto,
  WorkflowActionDto,
} from '../dto';
import {
  FundTransferDetails,
  Notesheet,
  NotesheetHistory,
  NotesheetItem,
  NotesheetRevisionChangeSummary,
} from '../entities';
import { applyApproverRevisionsAndBuildDiff } from '../helpers/approver-revision.helper';
import { normalizeOptionalHttpsUrl } from '../helpers/attachment-validation.helper';
import {
  ApprovalSignatureBlock,
  buildApprovalSummary,
  formatChangeSummaryReadable,
} from '../helpers/notesheet-approval.helper';
import {
  applyPriorWindowsFilter,
  matchesPriorWindow,
  PriorAssignmentWindow,
  resolvePriorAssignmentWindows,
} from '../helpers/prior-history.helper';
import {
  BuiltNotesheetItemRow,
  buildAndCalculateItems,
  buildFinancialComparisonSummary,
} from '../helpers/financial-calculation.helper';
import {
  assertCanRouteToVicePresident,
  getInitialSubmissionTarget,
  resolveWorkflowTransition,
} from '../helpers/notesheet-workflow.helper';
import { DocumentSequenceService } from './document-sequence.service';

export interface PaginatedNotesheetsResult {
  data: Notesheet[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface NotesheetDashboardSummaryResult {
  pendingCount: number;
  pendingAmount: number;
  pendingItems: Notesheet[];
  inApprovalCount: number;
  inApprovalAmount: number;
  sanctionedCount: number;
  sanctionedAmount: number;
  draftsCount: number;
  draftsAmount: number;
  allTotal: number;
  totalAmount: number;
  recentItems: Notesheet[];
  statusBreakdown: Array<{
    key: string;
    count: number;
    amount: number;
  }>;
  stageBreakdown: Array<{
    key: string;
    count: number;
    amount: number;
  }>;
}

export interface VerificationApprovalBlock extends ApprovalSignatureBlock {
  revisionNote: string | null;
}

export interface VerificationItemParticular {
  srNo: number;
  itemType: NotesheetItemType;
  label: string;
  qty: number | null;
  unitLabel: string | null;
  unitRate: number | null;
  honorariumAmount: number | null;
  taAmount: number | null;
  taDetails: string | null;
  amount: number;
}

export interface VerificationFinancialSummary {
  hasFinancialExpenditure: boolean;
  isProtected: boolean;
  isFinalSanctioned: boolean;
  isLocked: boolean;
  originalRequestedAmount: number | null;
  requestedAmount: number | null;
  hasRevisedAmount: boolean;
  revisedAmount: number | null;
  revisedByRole: RoleCode | null;
  revisedVersion: number | null;
  finalSanctionedAmount: number | null;
  approvedAmount: number | null;
  budgetStatus: BudgetStatus;
  budgetHead: string | null;
  expenseCategory: string | null;
  expensePurpose: string | null;
  workPurpose: string | null;
  itemParticulars: VerificationItemParticular[];
  payeeName: string | null;
  paymentStatus: NotesheetPaymentStatus;
  paymentReference: string | null;
  paidAt: Date | null;
  paidByName: string | null;
}

export interface VerificationMilestone {
  id: number;
  version: number;
  action: NotesheetAction;
  role: RoleCode | null;
  actorName: string | null;
  summary: string;
  actedAt: Date;
  isRevision: boolean;
  isFinalSanction: boolean;
}

export interface NotesheetVerificationSummary {
  verified: true;
  notesheetId: number | null;
  verificationCode: string;
  outwardNumber: string | null;
  inwardNumber: string | null;
  version: number;
  status: NotesheetStatus;
  priority: NotesheetPriority;
  visibility: NotesheetVisibility;
  isConfidentialProtected: boolean;
  notesheetType: NotesheetType;
  subject: string;
  university: {
    name: string;
    shortName: string | null;
    code: string;
  };
  institute: {
    name: string;
    code: string;
  } | null;
  department: {
    name: string;
    code: string;
  };
  initiator: {
    fullName: string;
    designation: string | null;
  };
  submittedAt: Date | null;
  completedAt: Date | null;
  financialVerification: VerificationFinancialSummary;
  approvalSummary: VerificationApprovalBlock[];
  milestones: VerificationMilestone[];
}

@Injectable()
export class NotesheetsService {
  constructor(
    @InjectRepository(Notesheet)
    private readonly notesheetRepository: Repository<Notesheet>,
    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,
    @InjectRepository(UserAssignmentHistory)
    private readonly assignmentHistoryRepository: Repository<UserAssignmentHistory>,
    private readonly dataSource: DataSource,
    private readonly sequenceService: DocumentSequenceService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async create(
    dto: CreateNotesheetDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<Notesheet> {
    if (
      actor.role !== RoleCode.ADMIN &&
      actor.permissions?.notesheets?.create === false
    ) {
      throw new ForbiddenException(
        'Your account does not have permission to create notesheets',
      );
    }

    const targetDepartmentId = this.resolveTargetDepartmentId(
      dto.departmentId,
      actor,
      scope,
    );
    const department = await this.loadDepartmentInUniversity(
      targetDepartmentId,
      scope.universityId,
      'Department',
    );
    const institute = await this.resolveInstitute(
      dto.instituteId,
      department,
      scope.universityId,
    );

    const targetUnit = dto.targetUnitId
      ? await this.loadDepartmentInUniversity(
          dto.targetUnitId,
          scope.universityId,
          'Target / Committee Unit',
        )
      : null;

    const routingMode =
      dto.routingMode ?? NotesheetRoutingMode.STANDARD;
    if (routingMode === NotesheetRoutingMode.DIRECT_TO_REGISTRAR) {
      this.assertCanUseDirectToRegistrar(actor, department.id, targetUnit);
    }

    const coInitiator = dto.coInitiatorUserId
      ? await this.loadActiveCoInitiator(
          dto.coInitiatorUserId,
          actor.userId,
          scope.universityId,
        )
      : null;

    if (dto.relatedNotesheetId) {
      await this.assertRelatedNotesheetExists(dto.relatedNotesheetId, scope);
    }

    const normalizedAttachmentUrl = normalizeOptionalHttpsUrl(dto.attachmentUrl);
    const normalizedAttachmentTitle = normalizedAttachmentUrl
      ? (dto.attachmentTitle?.trim() || null)
      : null;

    const { builtItems, computedTotal } = this.prepareItems(dto.items ?? []);
    const hasFinancial = Boolean(dto.hasFinancialExpenditure);
    const requestedAmount = hasFinancial
      ? (builtItems.length > 0
          ? computedTotal
          : Number(dto.requestedAmount ?? 0)
        ).toFixed(2)
      : null;

    const createdId = await this.dataSource.transaction(async (manager) => {
      const notesheetRepo = manager.getRepository(Notesheet);
      const itemRepo = manager.getRepository(NotesheetItem);

      const submitImmediately = Boolean(dto.submitImmediately);
      let outwardNumber: string | null = null;
      let verificationCode: string | null = null;
      let submittedAt: Date | null = null;
      let status = NotesheetStatus.DRAFT;
      let currentStepRole: RoleCode | null = null;

      if (submitImmediately) {
        const prefixCode = institute?.code ?? department.code;
        outwardNumber = await this.generateOutwardNumber(
          manager,
          scope.universityId,
          prefixCode,
          actor.userId,
        );
        verificationCode = outwardNumber;
        submittedAt = new Date();
        status = NotesheetStatus.SUBMITTED;
        currentStepRole = getInitialSubmissionTarget(actor.role, routingMode);
        assertCanRouteToVicePresident(actor.role, currentStepRole);
      }

      const notesheet = await notesheetRepo.save(
        notesheetRepo.create({
          universityId: scope.universityId,
          outwardNumber,
          inwardNumber: null,
          version: 1,
          instituteId: institute?.id ?? null,
          departmentId: department.id,
          targetUnitId: targetUnit?.id ?? null,
          coInitiatorUserId: coInitiator?.id ?? null,
          routingMode,
          notesheetType: dto.notesheetType ?? NotesheetType.ACADEMIC,
          subject: dto.subject.trim(),
          priority: dto.priority ?? NotesheetPriority.NORMAL,
          visibility: dto.visibility ?? NotesheetVisibility.NORMAL,
          requiredByDate: dto.requiredByDate ?? null,
          workflowDueDate: dto.workflowDueDate ?? null,
          referenceNo: dto.referenceNo?.trim() ?? null,
          relatedNotesheetId: dto.relatedNotesheetId ?? null,
          description: dto.description.trim(),
          detailedJustification: dto.detailedJustification.trim(),
          requestedAction: dto.requestedAction?.trim() ?? null,
          routingNotes: dto.routingNotes?.trim() ?? null,
          attachmentUrl: normalizedAttachmentUrl,
          attachmentTitle: normalizedAttachmentTitle,
          hasFinancialExpenditure: hasFinancial,
          requestedAmount,
          sanctionedAmount: null,
          budgetHead: hasFinancial ? (dto.budgetHead?.trim() ?? null) : null,
          expenseCategory: hasFinancial
            ? (dto.expenseCategory?.trim() ?? null)
            : null,
          expensePurpose: hasFinancial
            ? (dto.expensePurpose?.trim() || null)
            : null,
          payeeName: hasFinancial ? (dto.payeeName?.trim() || null) : null,
          budgetStatus: hasFinancial
            ? (dto.budgetStatus ?? BudgetStatus.SUBJECT_TO_ALLOCATION)
            : BudgetStatus.NOT_APPLICABLE,
          paymentStatus: NotesheetPaymentStatus.NOT_APPLICABLE,
          fundTransferDetails: hasFinancial
            ? this.normalizeFundTransferDetails(dto.fundTransferDetails)
            : null,
          status,
          currentStepRole,
          initiatorUserId: actor.userId,
          verificationCode,
          submittedAt,
          completedAt: null,
        }),
      );

      if (builtItems.length > 0) {
        await itemRepo.save(
          builtItems.map((item) =>
            itemRepo.create({
              ...item,
              universityId: scope.universityId,
              notesheetId: notesheet.id,
            }),
          ),
        );
      }

      await this.recordHistory(manager, {
        universityId: scope.universityId,
        notesheetId: notesheet.id,
        action: NotesheetAction.CREATED,
        fromRole: actor.role,
        toRole: null,
        version: 1,
        remarks: submitImmediately
          ? 'Created and submitted officially'
          : 'Saved as draft',
        actedBy: actor.userId,
      });

      if (submitImmediately) {
        if (
          currentStepRole === RoleCode.VICE_PRESIDENT &&
          actor.role === RoleCode.RO_OFFICE &&
          !notesheet.inwardNumber
        ) {
          await this.assignRoInwardNumber(
            manager,
            notesheet,
            actor.userId,
            actor.role,
            1,
          );
          await notesheetRepo.save(notesheet);
        }

        this.assertInwardBeforeVpForward(
          notesheet,
          currentStepRole,
          actor.role,
        );

        await this.recordHistory(manager, {
          universityId: scope.universityId,
          notesheetId: notesheet.id,
          action: NotesheetAction.SUBMITTED,
          fromRole: actor.role,
          toRole: currentStepRole,
          version: 1,
          remarks:
            routingMode === NotesheetRoutingMode.DIRECT_TO_REGISTRAR
              ? `Direct to Registrar Office routing (skipped home department approval)${targetUnit ? ` · Target Unit: [${targetUnit.code}] ${targetUnit.name}` : ''} · Outward: ${outwardNumber}`
              : `Submitted officially with outward number ${outwardNumber}`,
          actedBy: actor.userId,
        });
      }

      await this.auditService.log(
        {
          universityId: scope.universityId,
          userId: actor.userId,
          action: AuditAction.CREATE,
          tableName: TABLE_NAMES.NOTESHEETS,
          recordId: notesheet.id,
          newValues: {
            outwardNumber,
            inwardNumber: notesheet.inwardNumber,
            status,
            currentStepRole,
            departmentId: department.id,
            targetUnitId: targetUnit?.id ?? null,
            coInitiatorUserId: coInitiator?.id ?? null,
            routingMode,
            subject: notesheet.subject,
            version: 1,
            actorRole: actor.role,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return notesheet.id;
    });

    const created = await this.findOne(createdId, scope, actor);

    if (created.coInitiatorUserId) {
      await this.notificationsService.notifyUsers({
        universityId: created.universityId,
        userIds: [created.coInitiatorUserId],
        excludeUserId: actor.userId,
        type: 'NOTESHEET_ASSIGNED',
        title: `Joint Notesheet Created (${created.outwardNumber ?? `#${created.id}`})`,
        message: `${created.initiatorUser?.fullName ?? actor.email} added you as Co-Initiator on "${created.subject}".`,
        targetUrl: `/notesheets/${created.id}`,
      });
    }

    if (dto.submitImmediately && created.currentStepRole) {
      await this.notificationsService.notifyNotesheetStepRecipients({
        universityId: created.universityId,
        targetRole: created.currentStepRole,
        departmentId: created.departmentId,
        instituteId: created.instituteId,
        excludeUserId: actor.userId,
        type: 'NOTESHEET_ASSIGNED',
        title:
          created.routingMode === NotesheetRoutingMode.DIRECT_TO_REGISTRAR
            ? `Direct-to-Registrar Notesheet (${created.outwardNumber ?? `#${created.id}`})`
            : `New Notesheet For Review (${created.outwardNumber ?? `#${created.id}`})`,
        message: `${created.initiatorUser?.fullName ?? actor.email} submitted "${created.subject}".`,
        targetUrl: `/notesheets/${created.id}`,
      });
    }

    return created;
  }

  private async loadUserPriorWindows(
    actor: AuthenticatedUser,
    scope: TenantScope,
  ): Promise<PriorAssignmentWindow[]> {
    if (actor.role !== RoleCode.ADMIN && !actor.canViewPriorHistory) {
      throw new ForbiddenException(
        'Read-only access to prior assignment history is not enabled for your account',
      );
    }

    const historyRows = await this.assignmentHistoryRepository.find({
      where: { universityId: scope.universityId, userId: actor.userId },
      order: { effectiveFrom: 'ASC', id: 'ASC' },
    });

    return resolvePriorAssignmentWindows(
      historyRows,
      scope.assignmentEffectiveFrom ?? null,
    );
  }

  private applyActiveNotesheetScope(
    qb: SelectQueryBuilder<Notesheet>,
    actor: AuthenticatedUser,
    scope: TenantScope,
    departmentId?: number,
  ): void {
    const scopedFilter = buildScopedFilter(scope, departmentId);
    const actorUnitIds = Array.from(
      new Set(
        [scope.departmentId, scope.instituteId, scope.officeId].filter(
          (v): v is number => typeof v === 'number' && v > 0,
        ),
      ),
    );
    const isRoOfficeUser = actor.role === RoleCode.RO_OFFICE;

    qb.andWhere(
      new Brackets((scopeQb) => {
        scopeQb.where(
          new Brackets((stdQb) => {
            stdQb.where('1 = 1');
            if (
              scope.accessScope === AccessScope.ALL_ACADEMIC &&
              !scope.isSuperAdmin
            ) {
              stdQb.andWhere(
                '(department.type IN (:...academicUnitTypes) OR institute.type IN (:...academicUnitTypes))',
                {
                  academicUnitTypes: [
                    DepartmentType.INSTITUTE,
                    DepartmentType.DEPARTMENT,
                  ],
                },
              );
            }
            if (scopedFilter.instituteId && !scopedFilter.departmentId) {
              stdQb.andWhere(
                '(notesheet.instituteId = :scopeInstituteId OR notesheet.departmentId = :scopeInstituteId)',
                { scopeInstituteId: scopedFilter.instituteId },
              );
            } else if (scopedFilter.departmentId) {
              stdQb.andWhere('notesheet.departmentId = :departmentId', {
                departmentId: scopedFilter.departmentId,
              });
            }
          }),
        );

        scopeQb.orWhere(
          '(notesheet.initiatorUserId = :crossActorUserId OR notesheet.coInitiatorUserId = :crossActorUserId)',
          { crossActorUserId: actor.userId },
        );

        if (actorUnitIds.length > 0 && !departmentId) {
          scopeQb.orWhere('notesheet.targetUnitId IN (:...actorUnitIds)', {
            actorUnitIds,
          });
        }

        if (isRoOfficeUser) {
          scopeQb.orWhere(
            '(notesheet.routingMode = :directRoMode OR notesheet.currentStepRole = :roStepRole)',
            {
              directRoMode: NotesheetRoutingMode.DIRECT_TO_REGISTRAR,
              roStepRole: RoleCode.RO_OFFICE,
            },
          );
        }
      }),
    );

    if (!scope.isSuperAdmin && scope.assignmentEffectiveFrom) {
      qb.andWhere(
        `(notesheet.createdAt >= :assignmentEffectiveFrom
          OR notesheet.submittedAt >= :assignmentEffectiveFrom
          OR EXISTS (
            SELECT 1 FROM \`${TABLE_NAMES.NOTESHEET_HISTORY}\` h
            WHERE h.notesheet_id = notesheet.id
              AND h.acted_at >= :assignmentEffectiveFrom
          ))`,
        { assignmentEffectiveFrom: scope.assignmentEffectiveFrom },
      );
    }

    if (actor.role !== RoleCode.ADMIN) {
      qb.andWhere(
        '(notesheet.status != :draftStatus OR notesheet.initiatorUserId = :actorUserId OR notesheet.coInitiatorUserId = :actorUserId)',
        {
          draftStatus: NotesheetStatus.DRAFT,
          actorUserId: actor.userId,
        },
      );
    }
  }

  private buildLeanListQueryBuilder(
    scope: TenantScope,
  ): SelectQueryBuilder<Notesheet> {
    return this.notesheetRepository
      .createQueryBuilder('notesheet')
      .leftJoin('notesheet.institute', 'institute')
      .leftJoin('notesheet.department', 'department')
      .leftJoin('notesheet.targetUnit', 'targetUnit')
      .leftJoin('notesheet.initiatorUser', 'initiatorUser')
      .leftJoin('notesheet.coInitiatorUser', 'coInitiatorUser')
      .select([
        'notesheet.id',
        'notesheet.universityId',
        'notesheet.outwardNumber',
        'notesheet.inwardNumber',
        'notesheet.version',
        'notesheet.instituteId',
        'notesheet.departmentId',
        'notesheet.targetUnitId',
        'notesheet.coInitiatorUserId',
        'notesheet.routingMode',
        'notesheet.notesheetType',
        'notesheet.subject',
        'notesheet.priority',
        'notesheet.visibility',
        'notesheet.requiredByDate',
        'notesheet.workflowDueDate',
        'notesheet.referenceNo',
        'notesheet.relatedNotesheetId',
        'notesheet.attachmentUrl',
        'notesheet.attachmentTitle',
        'notesheet.hasFinancialExpenditure',
        'notesheet.requestedAmount',
        'notesheet.sanctionedAmount',
        'notesheet.budgetHead',
        'notesheet.expenseCategory',
        'notesheet.expensePurpose',
        'notesheet.payeeName',
        'notesheet.budgetStatus',
        'notesheet.paymentStatus',
        'notesheet.paymentReference',
        'notesheet.paidAt',
        'notesheet.paidByUserId',
        'notesheet.status',
        'notesheet.currentStepRole',
        'notesheet.initiatorUserId',
        'notesheet.verificationCode',
        'notesheet.submittedAt',
        'notesheet.completedAt',
        'notesheet.createdAt',
        'notesheet.updatedAt',
        'institute.id',
        'institute.code',
        'institute.name',
        'institute.type',
        'department.id',
        'department.code',
        'department.name',
        'department.type',
        'targetUnit.id',
        'targetUnit.code',
        'targetUnit.name',
        'targetUnit.type',
        'initiatorUser.id',
        'initiatorUser.fullName',
        'initiatorUser.email',
        'initiatorUser.designation',
        'coInitiatorUser.id',
        'coInitiatorUser.fullName',
        'coInitiatorUser.email',
        'coInitiatorUser.designation',
      ])
      .where('notesheet.universityId = :universityId', {
        universityId: scope.universityId,
      });
  }

  async getDashboardSummary(
    actor: AuthenticatedUser,
    scope: TenantScope,
  ): Promise<NotesheetDashboardSummaryResult> {
    if (
      actor.role !== RoleCode.ADMIN &&
      actor.permissions?.notesheets?.view === false
    ) {
      throw new ForbiddenException(
        'Your account does not have permission to view notesheets',
      );
    }

    const inboxStatuses = [
      ...ACTIVE_REVIEW_STATUSES,
      NotesheetStatus.CHANGES_REQUESTED,
      NotesheetStatus.REJECTED,
    ];

    const aggQb = this.notesheetRepository
      .createQueryBuilder('notesheet')
      .leftJoin('notesheet.institute', 'institute')
      .leftJoin('notesheet.department', 'department')
      .select('notesheet.status', 'status')
      .addSelect('notesheet.currentStepRole', 'currentStepRole')
      .addSelect('COUNT(notesheet.id)', 'rowCount')
      .addSelect(
        'SUM(CASE WHEN notesheet.hasFinancialExpenditure = 1 THEN COALESCE(notesheet.requestedAmount, 0) ELSE 0 END)',
        'requestedSum',
      )
      .addSelect(
        'SUM(CASE WHEN notesheet.hasFinancialExpenditure = 1 THEN COALESCE(notesheet.sanctionedAmount, notesheet.requestedAmount, 0) ELSE 0 END)',
        'effectiveSum',
      )
      .addSelect(
        `SUM(CASE
          WHEN notesheet.currentStepRole = :aggActorRole
           AND (notesheet.currentStepRole != :aggFacultyRole OR notesheet.initiatorUserId = :aggActorUserId)
           AND notesheet.status IN (:...aggInboxStatuses)
          THEN 1 ELSE 0 END)`,
        'inboxCount',
      )
      .addSelect(
        `SUM(CASE
          WHEN notesheet.currentStepRole = :aggActorRole
           AND (notesheet.currentStepRole != :aggFacultyRole OR notesheet.initiatorUserId = :aggActorUserId)
           AND notesheet.status IN (:...aggInboxStatuses)
           AND notesheet.hasFinancialExpenditure = 1
          THEN COALESCE(notesheet.requestedAmount, 0) ELSE 0 END)`,
        'inboxAmount',
      )
      .where('notesheet.universityId = :universityId', {
        universityId: scope.universityId,
      })
      .setParameters({
        aggActorRole: actor.role,
        aggFacultyRole: RoleCode.FACULTY,
        aggActorUserId: actor.userId,
        aggInboxStatuses: inboxStatuses,
      });

    this.applyActiveNotesheetScope(aggQb, actor, scope);
    aggQb.groupBy('notesheet.status').addGroupBy('notesheet.currentStepRole');

    const [rawRows, inboxList, recentList] = await Promise.all([
      aggQb.getRawMany<{
        status: NotesheetStatus;
        currentStepRole: RoleCode | null;
        rowCount: string;
        requestedSum: string;
        effectiveSum: string;
        inboxCount: string;
        inboxAmount: string;
      }>(),
      this.findAll({ inboxOnly: true, page: 1, limit: 6 }, actor, scope),
      this.findAll({ page: 1, limit: 6 }, actor, scope),
    ]);

    let pendingCount = 0;
    let pendingAmount = 0;
    let inApprovalCount = 0;
    let inApprovalAmount = 0;
    let sanctionedCount = 0;
    let sanctionedAmount = 0;
    let draftsCount = 0;
    let draftsAmount = 0;
    let allTotal = 0;
    let totalAmount = 0;

    const statusTotals = new Map<string, { count: number; amount: number }>([
      ['APPROVED', { count: 0, amount: 0 }],
      ['IN_REVIEW', { count: 0, amount: 0 }],
      ['ON_HOLD', { count: 0, amount: 0 }],
      ['RETURNED', { count: 0, amount: 0 }],
      ['DRAFT', { count: 0, amount: 0 }],
    ]);

    const stageTotals = new Map<string, { count: number; amount: number }>([
      ['FACULTY', { count: 0, amount: 0 }],
      ['HOD', { count: 0, amount: 0 }],
      ['HOI', { count: 0, amount: 0 }],
      ['RO_OFFICE', { count: 0, amount: 0 }],
      ['VICE_PRESIDENT', { count: 0, amount: 0 }],
      ['POST_SANCTION', { count: 0, amount: 0 }],
    ]);

    for (const row of rawRows) {
      const count = Number(row.rowCount ?? 0) || 0;
      const requested = Number(row.requestedSum ?? 0) || 0;
      const effective = Number(row.effectiveSum ?? 0) || 0;
      const rowInboxCount = Number(row.inboxCount ?? 0) || 0;
      const rowInboxAmount = Number(row.inboxAmount ?? 0) || 0;

      allTotal += count;
      totalAmount += effective;
      pendingCount += rowInboxCount;
      pendingAmount += rowInboxAmount;

      if (row.status === NotesheetStatus.IN_REVIEW) {
        inApprovalCount += count;
        inApprovalAmount += requested;
      } else if (row.status === NotesheetStatus.APPROVED) {
        sanctionedCount += count;
        sanctionedAmount += effective;
      } else if (row.status === NotesheetStatus.DRAFT) {
        draftsCount += count;
        draftsAmount += requested;
      }

      if (
        row.status === NotesheetStatus.APPROVED ||
        row.status === NotesheetStatus.COMPLETED
      ) {
        const sBucket = statusTotals.get('APPROVED')!;
        sBucket.count += count;
        sBucket.amount += effective;
        const stBucket = stageTotals.get('POST_SANCTION')!;
        stBucket.count += count;
        stBucket.amount += effective;
        continue;
      }

      const statusKey =
        row.status === NotesheetStatus.DRAFT ||
        row.status === NotesheetStatus.CANCELLED
          ? 'DRAFT'
          : row.status === NotesheetStatus.ON_HOLD
            ? 'ON_HOLD'
            : row.status === NotesheetStatus.CHANGES_REQUESTED ||
                row.status === NotesheetStatus.REJECTED
              ? 'RETURNED'
              : 'IN_REVIEW';

      const sBucket = statusTotals.get(statusKey)!;
      sBucket.count += count;
      sBucket.amount += effective;

      if (row.currentStepRole && stageTotals.has(row.currentStepRole)) {
        const stBucket = stageTotals.get(row.currentStepRole)!;
        stBucket.count += count;
        stBucket.amount += effective;
      }
    }

    return {
      pendingCount,
      pendingAmount,
      pendingItems: inboxList.data,
      inApprovalCount,
      inApprovalAmount,
      sanctionedCount,
      sanctionedAmount,
      draftsCount,
      draftsAmount,
      allTotal,
      totalAmount,
      recentItems: recentList.data,
      statusBreakdown: Array.from(statusTotals.entries()).map(([key, val]) => ({
        key,
        count: val.count,
        amount: val.amount,
      })),
      stageBreakdown: Array.from(stageTotals.entries()).map(([key, val]) => ({
        key,
        count: val.count,
        amount: val.amount,
      })),
    };
  }

  async findAll(
    query: ListNotesheetsQueryDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
  ): Promise<PaginatedNotesheetsResult> {
    if (
      actor.role !== RoleCode.ADMIN &&
      actor.permissions?.notesheets?.view === false
    ) {
      throw new ForbiddenException(
        'Your account does not have permission to view notesheets',
      );
    }

    const isPriorMode = query.scope === 'prior';
    if (isPriorMode && query.inboxOnly) {
      throw new BadRequestException(
        'Action Required filter is not permitted on read-only prior history',
      );
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 25;

    const qb = this.buildLeanListQueryBuilder(scope);

    if (isPriorMode) {
      const priorWindows = await this.loadUserPriorWindows(actor, scope);
      applyPriorWindowsFilter(qb, priorWindows);
      if (query.instituteId && query.instituteId > 0) {
        qb.andWhere(
          '(notesheet.instituteId = :filterInstituteId OR notesheet.departmentId = :filterInstituteId)',
          { filterInstituteId: query.instituteId },
        );
      }
      if (query.departmentId && query.departmentId > 0) {
        qb.andWhere('notesheet.departmentId = :departmentId', {
          departmentId: query.departmentId,
        });
      }
      if (actor.role !== RoleCode.ADMIN) {
        qb.andWhere(
          '(notesheet.status != :draftStatus OR notesheet.initiatorUserId = :actorUserId OR notesheet.coInitiatorUserId = :actorUserId)',
          {
            draftStatus: NotesheetStatus.DRAFT,
            actorUserId: actor.userId,
          },
        );
      }
    } else {
      this.applyActiveNotesheetScope(qb, actor, scope, query.departmentId);
      if (query.instituteId && query.instituteId > 0) {
        qb.andWhere(
          '(notesheet.instituteId = :filterInstituteId OR notesheet.departmentId = :filterInstituteId)',
          { filterInstituteId: query.instituteId },
        );
      }
    }

    if (query.status) {
      qb.andWhere('notesheet.status = :status', { status: query.status });
    }
    if (query.notesheetType) {
      qb.andWhere('notesheet.notesheetType = :notesheetType', {
        notesheetType: query.notesheetType,
      });
    }
    if (query.priority) {
      qb.andWhere('notesheet.priority = :priority', { priority: query.priority });
    }
    if (query.inboxOnly) {
      qb.andWhere('notesheet.currentStepRole = :actorRole', {
        actorRole: actor.role,
      })
        .andWhere(
          '(notesheet.currentStepRole != :facultyRole OR notesheet.initiatorUserId = :inboxActorUserId)',
          {
            facultyRole: RoleCode.FACULTY,
            inboxActorUserId: actor.userId,
          },
        )
        .andWhere('notesheet.status IN (:...inboxStatuses)', {
          inboxStatuses: [
            ...ACTIVE_REVIEW_STATUSES,
            NotesheetStatus.CHANGES_REQUESTED,
            NotesheetStatus.REJECTED,
          ],
        });
    }
    if (query.search?.trim()) {
      const search = `%${escapeLikePattern(query.search.trim())}%`;
      qb.andWhere(
        "(notesheet.subject LIKE :search ESCAPE '\\\\' OR notesheet.outwardNumber LIKE :search ESCAPE '\\\\' OR notesheet.inwardNumber LIKE :search ESCAPE '\\\\' OR initiatorUser.fullName LIKE :search ESCAPE '\\\\' OR initiatorUser.email LIKE :search ESCAPE '\\\\')",
        { search },
      );
    }

    qb.orderBy('notesheet.updatedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findOne(
    id: number,
    scope: TenantScope,
    actor?: AuthenticatedUser,
    viewScope?: 'active' | 'prior',
  ): Promise<Notesheet> {
    if (
      actor &&
      actor.role !== RoleCode.ADMIN &&
      actor.permissions?.notesheets?.view === false
    ) {
      throw new ForbiddenException(
        'Your account does not have permission to view notesheets',
      );
    }

    const notesheet = await this.notesheetRepository.findOne({
      where: { id },
      relations: {
        university: true,
        institute: true,
        department: true,
        targetUnit: true,
        initiatorUser: { role: true },
        coInitiatorUser: { role: true },
        paidByUser: { role: true },
        relatedNotesheet: true,
        items: true,
        attachments: { uploadedByUser: true },
        history: { actedByUser: { role: true } },
      },
      order: {
        items: { srNo: 'ASC' },
        attachments: { createdAt: 'ASC', id: 'ASC' },
        history: { actedAt: 'ASC', id: 'ASC' },
      },
    });

    if (!notesheet) {
      throw new NotFoundException(`Notesheet #${id} not found`);
    }

    if (viewScope === 'prior') {
      if (!actor) {
        throw new ForbiddenException('Authentication required for prior history');
      }
      if (notesheet.universityId !== scope.universityId) {
        throw new ForbiddenException(
          'Notesheet does not belong to your university',
        );
      }
      const priorWindows = await this.loadUserPriorWindows(actor, scope);
      const allowedInPrior = priorWindows.some((w) =>
        matchesPriorWindow(notesheet, w),
      );
      if (!allowedInPrior) {
        throw new ForbiddenException(
          'Notesheet does not fall within your authorized prior assignment history',
        );
      }
    } else {
      assertNotesheetScopeAccess(scope, notesheet, actor, 'Notesheet');
      assertEntityEffectiveFrom(scope, notesheet, 'Notesheet');
    }

    if (
      notesheet.status === NotesheetStatus.DRAFT &&
      actor &&
      notesheet.initiatorUserId !== actor.userId &&
      notesheet.coInitiatorUserId !== actor.userId &&
      actor.role !== RoleCode.ADMIN
    ) {
      throw new ForbiddenException(
        'Draft notesheets are only accessible to their initiator',
      );
    }

    return notesheet;
  }

  async verifyByCode(
    code: string,
    actor?: AuthenticatedUser,
    tenantUniversityId?: number,
  ): Promise<NotesheetVerificationSummary> {
    const normalized = code.trim();
    if (!normalized || normalized.length > 100) {
      throw new BadRequestException(
        'A valid verification code or notesheet number (1–100 characters) is required',
      );
    }

    const qb = this.notesheetRepository
      .createQueryBuilder('notesheet')
      .innerJoinAndSelect('notesheet.university', 'university')
      .leftJoinAndSelect('notesheet.institute', 'institute')
      .innerJoinAndSelect('notesheet.department', 'department')
      .innerJoinAndSelect('notesheet.initiatorUser', 'initiatorUser')
      .leftJoinAndSelect('initiatorUser.role', 'initiatorRole')
      .leftJoinAndSelect('notesheet.paidByUser', 'paidByUser')
      .leftJoinAndSelect('notesheet.items', 'items')
      .leftJoinAndSelect('notesheet.history', 'history')
      .leftJoinAndSelect('history.actedByUser', 'actedByUser')
      .where(
        '(notesheet.verificationCode = :code OR notesheet.outwardNumber = :code OR notesheet.inwardNumber = :code)',
        { code: normalized },
      )
      .andWhere('notesheet.status != :draftStatus', {
        draftStatus: NotesheetStatus.DRAFT,
      });

    if (tenantUniversityId !== undefined && tenantUniversityId > 0) {
      qb.andWhere('notesheet.universityId = :tenantUniversityId', {
        tenantUniversityId,
      });
    }

    const notesheet = await qb
      .orderBy('items.srNo', 'ASC')
      .addOrderBy('history.actedAt', 'ASC')
      .addOrderBy('history.id', 'ASC')
      .getOne();

    if (!notesheet) {
      throw new NotFoundException(
        `No official notesheet record found for '${normalized}'`,
      );
    }

    let isAuthorizedTenantMember = false;
    if (actor) {
      try {
        const actorScope = resolveTenantScope(actor);
        assertNotesheetScopeAccess(actorScope, notesheet, actor, 'Notesheet');
        assertEntityEffectiveFrom(actorScope, notesheet, 'Notesheet');
        isAuthorizedTenantMember = true;
      } catch {
        isAuthorizedTenantMember =
          (notesheet.initiatorUserId === actor.userId ||
            notesheet.coInitiatorUserId === actor.userId) &&
          actor.universityId === notesheet.universityId;
      }
    }

    const isConfidentialOrRestricted =
      notesheet.visibility === NotesheetVisibility.RESTRICTED ||
      notesheet.visibility === NotesheetVisibility.CONFIDENTIAL;
    const hideSensitiveMetadata =
      isConfidentialOrRestricted && !isAuthorizedTenantMember;

    const { blocks } = buildApprovalSummary(notesheet);
    const sortedHistory = [...(notesheet.history ?? [])].sort(
      (a, b) =>
        new Date(a.actedAt).getTime() - new Date(b.actedAt).getTime() ||
        a.id - b.id,
    );

    const latestRevisionNoteByRole = new Map<RoleCode, string>();
    if (!hideSensitiveMetadata) {
      for (const entry of sortedHistory) {
        if (
          entry.fromRole &&
          entry.changeSummary?.changedFields?.length
        ) {
          const readable = formatChangeSummaryReadable(entry.changeSummary);
          if (readable) {
            latestRevisionNoteByRole.set(entry.fromRole, readable);
          }
        }
      }
    }

    const sanitizedApprovalSummary: VerificationApprovalBlock[] = blocks.map(
      (block) => ({
        ...block,
        actorName: hideSensitiveMetadata ? null : block.actorName,
        actorDesignation: hideSensitiveMetadata ? null : block.actorDesignation,
        remarks: null,
        revisionNote: hideSensitiveMetadata
          ? null
          : (latestRevisionNoteByRole.get(block.role) ?? null),
      }),
    );

    const cmp = buildFinancialComparisonSummary(notesheet);
    const requestedNumeric =
      notesheet.requestedAmount !== null && notesheet.requestedAmount !== undefined
        ? Number(notesheet.requestedAmount)
        : cmp.originalRequestedAmount;
    const itemParticulars: VerificationItemParticular[] = hideSensitiveMetadata
      ? []
      : [...(notesheet.items ?? [])]
          .sort((a, b) => a.srNo - b.srNo)
          .map((item) => {
            const isExpert = item.itemType === NotesheetItemType.EXPERT_TA;
            const label = isExpert
              ? [item.expertName?.trim(), item.expertDetails?.trim()]
                  .filter(Boolean)
                  .join(' — ') || item.itemDescription.trim()
              : item.itemDescription.trim();
            const km =
              item.travelDistanceKm !== null && item.travelDistanceKm !== undefined
                ? Number(item.travelDistanceKm)
                : 0;
            const ratePerKm =
              item.taRatePerKm !== null && item.taRatePerKm !== undefined
                ? Number(item.taRatePerKm)
                : 0;
            const taDetails =
              isExpert && km > 0
                ? `${km} km @ Rs. ${ratePerKm}/km`
                : null;
            return {
              srNo: item.srNo,
              itemType: item.itemType,
              label: label || `Item #${item.srNo}`,
              qty:
                !isExpert && item.qty !== null && item.qty !== undefined
                  ? Number(item.qty)
                  : null,
              unitLabel: !isExpert ? (item.unitLabel?.trim() || null) : null,
              unitRate:
                !isExpert && item.unitRate !== null && item.unitRate !== undefined
                  ? Number(item.unitRate)
                  : null,
              honorariumAmount:
                isExpert &&
                item.honorariumAmount !== null &&
                item.honorariumAmount !== undefined
                  ? Number(item.honorariumAmount)
                  : null,
              taAmount:
                isExpert && item.taAmount !== null && item.taAmount !== undefined
                  ? Number(item.taAmount)
                  : null,
              taDetails,
              amount: Number(item.totalAmount ?? 0),
            };
          });
    const resolvedWorkPurpose = hideSensitiveMetadata
      ? null
      : notesheet.expensePurpose?.trim() ||
        (itemParticulars.length > 0
          ? itemParticulars.map((it) => it.label).join('; ')
          : notesheet.subject?.trim() || null);
    const financialVerification: VerificationFinancialSummary = {
      hasFinancialExpenditure: notesheet.hasFinancialExpenditure,
      isProtected: hideSensitiveMetadata && notesheet.hasFinancialExpenditure,
      isFinalSanctioned: cmp.isFinalSanctioned,
      isLocked: cmp.isFinalSanctioned,
      originalRequestedAmount: hideSensitiveMetadata
        ? null
        : cmp.originalRequestedAmount,
      requestedAmount: hideSensitiveMetadata ? null : requestedNumeric,
      hasRevisedAmount: hideSensitiveMetadata ? false : cmp.hasRevisedAmount,
      revisedAmount: hideSensitiveMetadata ? null : cmp.revisedAmount,
      revisedByRole: hideSensitiveMetadata ? null : cmp.revisedByRole,
      revisedVersion: hideSensitiveMetadata ? null : cmp.revisedVersion,
      finalSanctionedAmount: hideSensitiveMetadata
        ? null
        : cmp.finalSanctionedAmount,
      approvedAmount: hideSensitiveMetadata ? null : cmp.finalSanctionedAmount,
      budgetStatus: notesheet.budgetStatus,
      budgetHead: hideSensitiveMetadata ? null : (notesheet.budgetHead ?? null),
      expenseCategory: hideSensitiveMetadata
        ? null
        : (notesheet.expenseCategory ?? null),
      expensePurpose: hideSensitiveMetadata
        ? null
        : (notesheet.expensePurpose ?? null),
      workPurpose: resolvedWorkPurpose,
      itemParticulars,
      payeeName: hideSensitiveMetadata ? null : (notesheet.payeeName ?? null),
      paymentStatus: notesheet.hasFinancialExpenditure
        ? notesheet.paymentStatus
        : NotesheetPaymentStatus.NOT_APPLICABLE,
      paymentReference: hideSensitiveMetadata
        ? null
        : (notesheet.paymentReference ?? null),
      paidAt: hideSensitiveMetadata ? null : (notesheet.paidAt ?? null),
      paidByName: hideSensitiveMetadata
        ? null
        : (notesheet.paidByUser?.fullName ?? null),
    };

    const milestones: VerificationMilestone[] = [];
    for (const entry of sortedHistory) {
      if (entry.action === NotesheetAction.CREATED) {
        continue;
      }
      const hasRevision = Boolean(entry.changeSummary?.changedFields?.length);
      const isKeyAction =
        hasRevision ||
        entry.action === NotesheetAction.APPROVED ||
        entry.action === NotesheetAction.INWARD_ASSIGNED ||
        entry.action === NotesheetAction.RETURNED_FOR_REVISION ||
        entry.action === NotesheetAction.REJECTED ||
        entry.action === NotesheetAction.HELD ||
        entry.action === NotesheetAction.RESUBMITTED ||
        entry.action === NotesheetAction.PAYMENT_RECORDED;

      if (!isKeyAction) {
        continue;
      }

      let summaryText: string;
      if (hideSensitiveMetadata) {
        if (entry.action === NotesheetAction.APPROVED) {
          summaryText = 'Final approval & sanction granted [Locked]';
        } else if (entry.action === NotesheetAction.INWARD_ASSIGNED) {
          summaryText = notesheet.inwardNumber
            ? `R.O Inward assigned (${notesheet.inwardNumber})`
            : 'R.O Inward assigned';
        } else if (hasRevision) {
          summaryText = `Revised at v${entry.version} (Protected details)`;
        } else if (entry.action === NotesheetAction.RESUBMITTED) {
          summaryText = `Resubmitted as v${entry.version}`;
        } else if (entry.action === NotesheetAction.PAYMENT_RECORDED) {
          summaryText = 'Payment disbursement recorded by Accounts';
        } else if (entry.action === NotesheetAction.RETURNED_FOR_REVISION) {
          summaryText = 'Returned 1 step back for revision';
        } else if (entry.action === NotesheetAction.REJECTED) {
          summaryText = 'Rejected 1 step back at stage';
        } else {
          summaryText = 'Workflow stage paused / held';
        }
      } else {
        const readableDiff =
          hasRevision && entry.changeSummary
            ? formatChangeSummaryReadable(entry.changeSummary)
            : '';
        if (readableDiff) {
          summaryText = readableDiff;
        } else if (entry.action === NotesheetAction.APPROVED) {
          summaryText = 'Final approval & sanction granted [Locked]';
        } else if (entry.action === NotesheetAction.INWARD_ASSIGNED) {
          summaryText = notesheet.inwardNumber
            ? `RO Office assigned inward number ${notesheet.inwardNumber}`
            : (entry.remarks ?? 'R.O Inward assigned');
        } else if (entry.action === NotesheetAction.RESUBMITTED) {
          summaryText = `Resubmitted revised notesheet (v${entry.version})`;
        } else if (entry.action === NotesheetAction.PAYMENT_RECORDED) {
          summaryText = entry.remarks?.trim() || 'Payment disbursed by Accounts';
        } else {
          const cleanRem = entry.remarks?.trim();
          const isPlaceholder =
            !cleanRem ||
            ['na', 'n/a', 'nil', 'none', '-', '—'].includes(
              cleanRem.toLowerCase(),
            );
          summaryText = isPlaceholder
            ? entry.action.replace(/_/g, ' ')
            : cleanRem;
        }
      }

      milestones.push({
        id: entry.id,
        version: entry.version,
        action: entry.action,
        role: entry.fromRole,
        actorName: hideSensitiveMetadata
          ? null
          : (entry.actedByUser?.fullName ?? null),
        summary: summaryText,
        actedAt: entry.actedAt,
        isRevision: hasRevision,
        isFinalSanction: entry.action === NotesheetAction.APPROVED,
      });
    }

    return {
      verified: true,
      notesheetId: isAuthorizedTenantMember ? notesheet.id : null,
      verificationCode:
        notesheet.verificationCode ?? notesheet.outwardNumber ?? normalized,
      outwardNumber: notesheet.outwardNumber,
      inwardNumber: notesheet.inwardNumber,
      version: notesheet.version,
      status: notesheet.status,
      priority: notesheet.priority,
      visibility: notesheet.visibility,
      isConfidentialProtected: hideSensitiveMetadata,
      notesheetType: notesheet.notesheetType,
      subject: hideSensitiveMetadata
        ? notesheet.visibility === NotesheetVisibility.RESTRICTED
          ? '[Restricted Subject — Sign in to ERP with Authorized Scope to View]'
          : '[Confidential Subject — Sign in to ERP with Authorized Scope to View]'
        : notesheet.subject,
      university: {
        name: notesheet.university.name,
        shortName: notesheet.university.shortName,
        code: notesheet.university.code,
      },
      institute: notesheet.institute
        ? {
            name: notesheet.institute.name,
            code: notesheet.institute.code,
          }
        : null,
      department: {
        name: notesheet.department.name,
        code: notesheet.department.code,
      },
      initiator: {
        fullName: hideSensitiveMetadata
          ? '[Protected — Sign in to ERP]'
          : notesheet.initiatorUser.fullName,
        designation: hideSensitiveMetadata
          ? null
          : notesheet.initiatorUser.designation,
      },
      submittedAt: notesheet.submittedAt,
      completedAt: notesheet.completedAt,
      financialVerification,
      approvalSummary: sanitizedApprovalSummary,
      milestones,
    };
  }

  async update(
    id: number,
    dto: UpdateNotesheetDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<Notesheet> {
    await this.dataSource.transaction(async (manager) => {
      const notesheet = await this.lockAndVerifyNotesheet(
        manager,
        id,
        scope,
        actor,
      );

      if (!EDITABLE_NOTESHEET_STATUSES.has(notesheet.status)) {
        throw new BadRequestException(
          `Notesheet cannot be edited in '${notesheet.status}' status`,
        );
      }

      if (
        notesheet.initiatorUserId !== actor.userId &&
        actor.role !== RoleCode.ADMIN
      ) {
        throw new ForbiddenException(
          'Only the initiator can edit this notesheet',
        );
      }

      if (
        notesheet.status !== NotesheetStatus.DRAFT &&
        notesheet.currentStepRole !== actor.role &&
        actor.role !== RoleCode.ADMIN
      ) {
        throw new ForbiddenException(
          'Returned notesheet can only be edited when assigned back to your step',
        );
      }

      if (dto.relatedNotesheetId) {
        if (dto.relatedNotesheetId === notesheet.id) {
          throw new BadRequestException('A notesheet cannot reference itself');
        }
        await this.assertRelatedNotesheetExists(dto.relatedNotesheetId, scope);
      }

      const oldValues = {
        subject: notesheet.subject,
        priority: notesheet.priority,
        visibility: notesheet.visibility,
        requestedAmount: notesheet.requestedAmount,
        status: notesheet.status,
      };

      let targetDepartmentId = notesheet.departmentId;
      if (
        dto.departmentId !== undefined &&
        (scope.isUniversityWide || scope.isSuperAdmin)
      ) {
        await this.loadDepartmentInUniversity(
          dto.departmentId,
          scope.universityId,
          'Department',
        );
        targetDepartmentId = dto.departmentId;
      }

      if (dto.instituteId !== undefined) {
        if (dto.instituteId !== null) {
          await this.loadDepartmentInUniversity(
            dto.instituteId,
            scope.universityId,
            'Institute',
          );
        }
        notesheet.instituteId = dto.instituteId;
      }

      notesheet.departmentId = targetDepartmentId;
      if (dto.targetUnitId !== undefined) {
        if (dto.targetUnitId === null) {
          notesheet.targetUnitId = null;
        } else {
          await this.loadDepartmentInUniversity(
            dto.targetUnitId,
            scope.universityId,
            'Target / Committee Unit',
          );
          notesheet.targetUnitId = dto.targetUnitId;
        }
      }
      if (dto.coInitiatorUserId !== undefined) {
        if (dto.coInitiatorUserId === null) {
          notesheet.coInitiatorUserId = null;
        } else {
          await this.loadActiveCoInitiator(
            dto.coInitiatorUserId,
            actor.userId,
            scope.universityId,
          );
          notesheet.coInitiatorUserId = dto.coInitiatorUserId;
        }
      }
      if (dto.routingMode !== undefined) {
        notesheet.routingMode = dto.routingMode;
      }
      if (notesheet.routingMode === NotesheetRoutingMode.DIRECT_TO_REGISTRAR) {
        const effectiveTargetUnit = notesheet.targetUnitId
          ? await this.loadDepartmentInUniversity(
              notesheet.targetUnitId,
              scope.universityId,
              'Target / Committee Unit',
            )
          : null;
        this.assertCanUseDirectToRegistrar(
          actor,
          notesheet.departmentId,
          effectiveTargetUnit,
        );
      }
      if (dto.notesheetType !== undefined) notesheet.notesheetType = dto.notesheetType;
      if (dto.subject !== undefined) notesheet.subject = dto.subject.trim();
      if (dto.priority !== undefined) notesheet.priority = dto.priority;
      if (dto.visibility !== undefined) notesheet.visibility = dto.visibility;
      if (dto.requiredByDate !== undefined) notesheet.requiredByDate = dto.requiredByDate;
      if (dto.workflowDueDate !== undefined) notesheet.workflowDueDate = dto.workflowDueDate;
      if (dto.referenceNo !== undefined) {
        notesheet.referenceNo = dto.referenceNo?.trim() ?? null;
      }
      if (dto.relatedNotesheetId !== undefined) {
        notesheet.relatedNotesheetId = dto.relatedNotesheetId;
      }
      if (dto.description !== undefined) notesheet.description = dto.description.trim();
      if (dto.detailedJustification !== undefined) {
        notesheet.detailedJustification = dto.detailedJustification.trim();
      }
      if (dto.requestedAction !== undefined) {
        notesheet.requestedAction = dto.requestedAction?.trim() ?? null;
      }
      if (dto.routingNotes !== undefined) {
        notesheet.routingNotes = dto.routingNotes?.trim() ?? null;
      }
      if (dto.attachmentUrl !== undefined) {
        notesheet.attachmentUrl = normalizeOptionalHttpsUrl(dto.attachmentUrl);
        if (!notesheet.attachmentUrl) {
          notesheet.attachmentTitle = null;
        }
      }
      if (dto.attachmentTitle !== undefined) {
        notesheet.attachmentTitle = notesheet.attachmentUrl
          ? (dto.attachmentTitle?.trim() || null)
          : null;
      }

      if (dto.hasFinancialExpenditure !== undefined) {
        notesheet.hasFinancialExpenditure = dto.hasFinancialExpenditure;
      }
      if (dto.budgetHead !== undefined) {
        notesheet.budgetHead = dto.budgetHead?.trim() ?? null;
      }
      if (dto.expenseCategory !== undefined) {
        notesheet.expenseCategory = dto.expenseCategory?.trim() ?? null;
      }
      if (dto.expensePurpose !== undefined) {
        notesheet.expensePurpose = dto.expensePurpose?.trim() || null;
      }
      if (dto.payeeName !== undefined) {
        notesheet.payeeName = dto.payeeName?.trim() || null;
      }
      if (dto.budgetStatus !== undefined) {
        notesheet.budgetStatus = dto.budgetStatus;
      }

      const itemRepo = manager.getRepository(NotesheetItem);
      if (!notesheet.hasFinancialExpenditure) {
        await itemRepo.softDelete({
          notesheetId: notesheet.id,
          universityId: scope.universityId,
        });
        notesheet.requestedAmount = null;
        notesheet.budgetHead = null;
        notesheet.expenseCategory = null;
        notesheet.expensePurpose = null;
        notesheet.payeeName = null;
        notesheet.budgetStatus = BudgetStatus.NOT_APPLICABLE;
        notesheet.paymentStatus = NotesheetPaymentStatus.NOT_APPLICABLE;
        notesheet.fundTransferDetails = null;
      } else {
        if (dto.fundTransferDetails !== undefined) {
          notesheet.fundTransferDetails = this.normalizeFundTransferDetails(
            dto.fundTransferDetails,
          );
        }
        if (dto.items !== undefined) {
          await itemRepo.softDelete({
            notesheetId: notesheet.id,
            universityId: scope.universityId,
          });
          const { builtItems, computedTotal } = this.prepareItems(dto.items);
          if (builtItems.length > 0) {
            await itemRepo.save(
              builtItems.map((item) =>
                itemRepo.create({
                  ...item,
                  universityId: scope.universityId,
                  notesheetId: notesheet.id,
                }),
              ),
            );
            notesheet.requestedAmount = computedTotal.toFixed(2);
          } else {
            notesheet.requestedAmount =
              dto.requestedAmount !== undefined && dto.requestedAmount !== null
                ? dto.requestedAmount.toFixed(2)
                : '0.00';
          }
        } else if (dto.requestedAmount !== undefined) {
          notesheet.requestedAmount =
            dto.requestedAmount !== null ? dto.requestedAmount.toFixed(2) : null;
        }
      }

      await manager.getRepository(Notesheet).save(notesheet);

      await this.recordHistory(manager, {
        universityId: scope.universityId,
        notesheetId: notesheet.id,
        action: NotesheetAction.UPDATED,
        fromRole: actor.role,
        toRole: notesheet.currentStepRole,
        version: notesheet.version,
        remarks: 'Notesheet details updated',
        actedBy: actor.userId,
      });

      await this.auditService.log(
        {
          universityId: scope.universityId,
          userId: actor.userId,
          action: AuditAction.UPDATE,
          tableName: TABLE_NAMES.NOTESHEETS,
          recordId: notesheet.id,
          oldValues,
          newValues: {
            subject: notesheet.subject,
            priority: notesheet.priority,
            visibility: notesheet.visibility,
            requestedAmount: notesheet.requestedAmount,
            status: notesheet.status,
            version: notesheet.version,
            actorRole: actor.role,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );
    });

    return this.findOne(id, scope, actor);
  }

  async submitDraft(
    id: number,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<Notesheet> {
    await this.dataSource.transaction(async (manager) => {
      const notesheet = await this.lockAndVerifyNotesheet(
        manager,
        id,
        scope,
        actor,
      );

      if (notesheet.status !== NotesheetStatus.DRAFT) {
        throw new BadRequestException(
          `Only DRAFT notesheets can be submitted via submit; current status is '${notesheet.status}'`,
        );
      }

      if (
        notesheet.initiatorUserId !== actor.userId &&
        actor.role !== RoleCode.ADMIN
      ) {
        throw new ForbiddenException(
          'Only the initiator can submit this draft notesheet',
        );
      }

      const prefixCode = await this.resolveOutwardPrefixCode(manager, notesheet);
      const outwardNumber =
        notesheet.outwardNumber ??
        (await this.generateOutwardNumber(
          manager,
          notesheet.universityId,
          prefixCode,
          actor.userId,
        ));

      if (notesheet.routingMode === NotesheetRoutingMode.DIRECT_TO_REGISTRAR) {
        const effectiveTargetUnit = notesheet.targetUnitId
          ? await this.loadDepartmentInUniversity(
              notesheet.targetUnitId,
              notesheet.universityId,
              'Target / Committee Unit',
            )
          : null;
        this.assertCanUseDirectToRegistrar(
          actor,
          notesheet.departmentId,
          effectiveTargetUnit,
        );
      }

      const nextStepRole = getInitialSubmissionTarget(
        actor.role,
        notesheet.routingMode,
      );
      assertCanRouteToVicePresident(actor.role, nextStepRole);
      const oldValues = {
        status: notesheet.status,
        outwardNumber: notesheet.outwardNumber,
        inwardNumber: notesheet.inwardNumber,
        currentStepRole: notesheet.currentStepRole,
        routingMode: notesheet.routingMode,
      };

      notesheet.outwardNumber = outwardNumber;
      notesheet.verificationCode = notesheet.verificationCode ?? outwardNumber;
      notesheet.status = NotesheetStatus.SUBMITTED;
      notesheet.currentStepRole = nextStepRole;
      notesheet.submittedAt = notesheet.submittedAt ?? new Date();

      if (
        nextStepRole === RoleCode.VICE_PRESIDENT &&
        actor.role === RoleCode.RO_OFFICE &&
        !notesheet.inwardNumber
      ) {
        await this.assignRoInwardNumber(
          manager,
          notesheet,
          actor.userId,
          actor.role,
          notesheet.version,
        );
      }

      this.assertInwardBeforeVpForward(notesheet, nextStepRole, actor.role);

      await manager.getRepository(Notesheet).save(notesheet);

      await this.recordHistory(manager, {
        universityId: notesheet.universityId,
        notesheetId: notesheet.id,
        action: NotesheetAction.SUBMITTED,
        fromRole: actor.role,
        toRole: nextStepRole,
        version: notesheet.version,
        remarks:
          notesheet.routingMode === NotesheetRoutingMode.DIRECT_TO_REGISTRAR
            ? `Direct to Registrar Office routing (skipped home department approval) · Outward: ${outwardNumber}`
            : `Submitted officially with outward number ${outwardNumber}`,
        actedBy: actor.userId,
      });

      await this.auditService.log(
        {
          universityId: notesheet.universityId,
          userId: actor.userId,
          action: AuditAction.WORKFLOW_TRANSITION,
          tableName: TABLE_NAMES.NOTESHEETS,
          recordId: notesheet.id,
          oldValues,
          newValues: {
            status: notesheet.status,
            outwardNumber: notesheet.outwardNumber,
            currentStepRole: notesheet.currentStepRole,
            routingMode: notesheet.routingMode,
            targetUnitId: notesheet.targetUnitId,
            coInitiatorUserId: notesheet.coInitiatorUserId,
            version: notesheet.version,
            actorRole: actor.role,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );
    });

    const submitted = await this.findOne(id, scope, actor);

    if (submitted.coInitiatorUserId) {
      await this.notificationsService.notifyUsers({
        universityId: submitted.universityId,
        userIds: [submitted.coInitiatorUserId],
        excludeUserId: actor.userId,
        type: 'NOTESHEET_FORWARDED',
        title: `Joint Notesheet Submitted (${submitted.outwardNumber ?? `#${submitted.id}`})`,
        message: `${submitted.initiatorUser?.fullName ?? actor.email} submitted "${submitted.subject}" to ${submitted.currentStepRole ?? 'review'}.`,
        targetUrl: `/notesheets/${submitted.id}`,
      });
    }

    if (submitted.currentStepRole) {
      await this.notificationsService.notifyNotesheetStepRecipients({
        universityId: submitted.universityId,
        targetRole: submitted.currentStepRole,
        departmentId: submitted.departmentId,
        instituteId: submitted.instituteId,
        excludeUserId: actor.userId,
        type: 'NOTESHEET_ASSIGNED',
        title:
          submitted.routingMode === NotesheetRoutingMode.DIRECT_TO_REGISTRAR
            ? `Direct-to-Registrar Notesheet (${submitted.outwardNumber ?? `#${submitted.id}`})`
            : `Notesheet Routed For Review (${submitted.outwardNumber ?? `#${submitted.id}`})`,
        message: `${submitted.initiatorUser?.fullName ?? actor.email} submitted "${submitted.subject}".`,
        targetUrl: `/notesheets/${submitted.id}`,
      });
    }

    return submitted;
  }

  async performWorkflowAction(
    id: number,
    dto: WorkflowActionDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<Notesheet> {
    if (
      actor.role !== RoleCode.ADMIN &&
      dto.action !== WorkflowAction.RESUBMIT &&
      actor.permissions?.notesheets?.approve === false
    ) {
      throw new ForbiddenException(
        'Your account does not have permission to review or approve notesheets',
      );
    }

    if (
      dto.revisions !== undefined &&
      dto.action !== WorkflowAction.APPROVE &&
      dto.action !== WorkflowAction.FORWARD
    ) {
      throw new BadRequestException(
        'Revisions during workflow action are only permitted when approving or endorsing',
      );
    }

    let transitionMeta: {
      nextStepRole: RoleCode | null;
      isFinalApproval: boolean;
      remarks: string | null;
    } = {
      nextStepRole: null,
      isFinalApproval: false,
      remarks: null,
    };

    await this.dataSource.transaction(async (manager) => {
      const notesheet = await this.lockAndVerifyNotesheet(
        manager,
        id,
        scope,
        actor,
      );
      const plan = resolveWorkflowTransition(notesheet, actor, dto);
      transitionMeta = {
        nextStepRole: plan.nextStepRole,
        isFinalApproval: plan.isFinalApproval,
        remarks: plan.remarks,
      };

      const oldValues = {
        subject: notesheet.subject,
        status: notesheet.status,
        currentStepRole: notesheet.currentStepRole,
        version: notesheet.version,
        inwardNumber: notesheet.inwardNumber,
        requestedAmount: notesheet.requestedAmount,
        sanctionedAmount: notesheet.sanctionedAmount,
      };

      const revisionResult =
        dto.action === WorkflowAction.APPROVE ||
        dto.action === WorkflowAction.FORWARD
          ? await applyApproverRevisionsAndBuildDiff({
              manager,
              notesheet,
              scope,
              revisions: dto.revisions,
              sanctionedAmountInput: dto.sanctionedAmount,
              isFinalApproval: plan.isFinalApproval,
            })
          : {
              hasRevisions: false,
              newVersion: plan.nextVersion,
              changeSummary: null,
            };

      const effectiveVersion = revisionResult.hasRevisions
        ? revisionResult.newVersion
        : plan.nextVersion;

      const manualInward = dto.roInwardNumber?.trim();
      if (manualInward && actor.role === RoleCode.RO_OFFICE) {
        await this.assignRoInwardNumber(
          manager,
          notesheet,
          actor.userId,
          actor.role,
          effectiveVersion,
          manualInward,
        );
      } else {
        const needsInwardNumber =
          plan.requiresInwardNumber ||
          (plan.nextStepRole === RoleCode.VICE_PRESIDENT &&
            actor.role === RoleCode.RO_OFFICE &&
            !notesheet.inwardNumber);

        if (needsInwardNumber) {
          await this.assignRoInwardNumber(
            manager,
            notesheet,
            actor.userId,
            actor.role,
            effectiveVersion,
          );
        }
      }

      this.assertInwardBeforeVpForward(notesheet, plan.nextStepRole, actor.role);

      notesheet.status = plan.nextStatus;
      notesheet.currentStepRole = plan.nextStepRole;
      notesheet.version = effectiveVersion;
      if (dto.action === WorkflowAction.SEND_TO_DEPARTMENT_CHAIN) {
        notesheet.routingMode = NotesheetRoutingMode.STANDARD;
      }

      if (plan.isFinalApproval) {
        notesheet.completedAt = new Date();
        if (notesheet.hasFinancialExpenditure) {
          if (dto.sanctionedAmount !== undefined) {
            notesheet.sanctionedAmount = dto.sanctionedAmount.toFixed(2);
          } else if (notesheet.requestedAmount) {
            notesheet.sanctionedAmount = notesheet.requestedAmount;
          }
          notesheet.budgetStatus = BudgetStatus.APPROVED;
          notesheet.paymentStatus = NotesheetPaymentStatus.PENDING_PAYMENT;
        } else {
          notesheet.paymentStatus = NotesheetPaymentStatus.NOT_APPLICABLE;
        }
      }

      await manager.getRepository(Notesheet).save(notesheet);

      await this.recordHistory(manager, {
        universityId: notesheet.universityId,
        notesheetId: notesheet.id,
        action: plan.historyAction,
        fromRole: plan.fromRole,
        toRole: plan.toRole,
        version: effectiveVersion,
        remarks: plan.remarks,
        changeSummary: revisionResult.changeSummary,
        actedBy: actor.userId,
      });

      await this.auditService.log(
        {
          universityId: notesheet.universityId,
          userId: actor.userId,
          action: AuditAction.WORKFLOW_TRANSITION,
          tableName: TABLE_NAMES.NOTESHEETS,
          recordId: notesheet.id,
          oldValues,
          newValues: {
            workflowAction: dto.action,
            actorRole: actor.role,
            status: notesheet.status,
            currentStepRole: notesheet.currentStepRole,
            version: notesheet.version,
            inwardNumber: notesheet.inwardNumber,
            requestedAmount: notesheet.requestedAmount,
            sanctionedAmount: notesheet.sanctionedAmount,
            revisionApplied: revisionResult.hasRevisions,
            changeSummary: revisionResult.changeSummary,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );
    });

    const updated = await this.findOne(id, scope, actor);
    const refLabel = updated.outwardNumber ?? `#${updated.id}`;
    const targetUrl = `/notesheets/${updated.id}`;
    const remarkNote = transitionMeta.remarks ? ` (${transitionMeta.remarks})` : '';
    const proposerIds = [
      updated.initiatorUserId,
      ...(updated.coInitiatorUserId ? [updated.coInitiatorUserId] : []),
    ];

    if (dto.action === WorkflowAction.RETURN) {
      await this.notificationsService.notifyUsers({
        universityId: updated.universityId,
        userIds: proposerIds,
        excludeUserId: actor.userId,
        type: 'NOTESHEET_RETURNED',
        title: `Query / Returned (${refLabel})`,
        message: `${actor.role} returned "${updated.subject}" for revision${remarkNote}.`,
        targetUrl,
      });
      if (
        updated.currentStepRole &&
        updated.currentStepRole !== RoleCode.FACULTY
      ) {
        await this.notificationsService.notifyNotesheetStepRecipients({
          universityId: updated.universityId,
          targetRole: updated.currentStepRole,
          departmentId: updated.departmentId,
          instituteId: updated.instituteId,
          excludeUserId: actor.userId,
          type: 'NOTESHEET_RETURNED',
          title: `Notesheet Returned For Review (${refLabel})`,
          message: `${actor.role} returned "${updated.subject}" to ${updated.currentStepRole}${remarkNote}.`,
          targetUrl,
        });
      }
    } else if (dto.action === WorkflowAction.HOLD) {
      await this.notificationsService.notifyUsers({
        universityId: updated.universityId,
        userIds: proposerIds,
        excludeUserId: actor.userId,
        type: 'NOTESHEET_HOLD',
        title: `Notesheet Placed On Hold (${refLabel})`,
        message: `${actor.role} placed "${updated.subject}" on hold${remarkNote}.`,
        targetUrl,
      });
    } else if (dto.action === WorkflowAction.REJECT) {
      await this.notificationsService.notifyUsers({
        universityId: updated.universityId,
        userIds: proposerIds,
        excludeUserId: actor.userId,
        type: 'NOTESHEET_REJECTED',
        title: `Notesheet Rejected (${refLabel})`,
        message: `${actor.role} rejected "${updated.subject}"${remarkNote}.`,
        targetUrl,
      });
      if (
        updated.currentStepRole &&
        updated.currentStepRole !== RoleCode.FACULTY
      ) {
        await this.notificationsService.notifyNotesheetStepRecipients({
          universityId: updated.universityId,
          targetRole: updated.currentStepRole,
          departmentId: updated.departmentId,
          instituteId: updated.instituteId,
          excludeUserId: actor.userId,
          type: 'NOTESHEET_REJECTED',
          title: `Notesheet Rejected (${refLabel})`,
          message: `${actor.role} rejected "${updated.subject}" back to ${updated.currentStepRole}${remarkNote}.`,
          targetUrl,
        });
      }
    } else if (
      transitionMeta.isFinalApproval &&
      updated.status === NotesheetStatus.APPROVED
    ) {
      await this.notificationsService.notifyUsers({
        universityId: updated.universityId,
        userIds: proposerIds,
        excludeUserId: actor.userId,
        type: 'NOTESHEET_APPROVED',
        title: `Notesheet Sanctioned & Approved (${refLabel})`,
        message: `"${updated.subject}" received final approval from Vice President${updated.sanctionedAmount ? ` (Rs. ${Number(updated.sanctionedAmount).toLocaleString('en-IN')})` : ''}.`,
        targetUrl,
      });
      await this.notificationsService.notifyNotesheetStepRecipients({
        universityId: updated.universityId,
        targetRole: RoleCode.RO_OFFICE,
        departmentId: updated.departmentId,
        instituteId: updated.instituteId,
        excludeUserId: actor.userId,
        type: 'NOTESHEET_ASSIGNED',
        title: `Sanctioned Notesheet Routed to R.O Office (${refLabel})`,
        message: `"${updated.subject}" is approved and routed to R.O Office for follow-up.`,
        targetUrl,
      });
      if (updated.hasFinancialExpenditure) {
        await this.notificationsService.notifyNotesheetStepRecipients({
          universityId: updated.universityId,
          targetRole: RoleCode.ACCOUNTS,
          departmentId: updated.departmentId,
          instituteId: updated.instituteId,
          excludeUserId: actor.userId,
          type: 'NOTESHEET_PAYMENT_PENDING',
          title: `Payment Verification Ready (${refLabel})`,
          message: `"${updated.subject}" was sanctioned${updated.sanctionedAmount ? ` for Rs. ${Number(updated.sanctionedAmount).toLocaleString('en-IN')}` : ''} and is awaiting Accounts disbursement.`,
          targetUrl: `/verify?code=${encodeURIComponent(updated.inwardNumber ?? updated.outwardNumber ?? String(updated.id))}`,
        });
      }
    } else {
      if (updated.currentStepRole) {
        await this.notificationsService.notifyNotesheetStepRecipients({
          universityId: updated.universityId,
          targetRole: updated.currentStepRole,
          departmentId: updated.departmentId,
          instituteId: updated.instituteId,
          excludeUserId: actor.userId,
          type: 'NOTESHEET_ASSIGNED',
          title: `Notesheet Routed For Your Action (${refLabel})`,
          message: `${actor.role} routed "${updated.subject}" to ${updated.currentStepRole}.`,
          targetUrl,
        });
      }
      await this.notificationsService.notifyUsers({
        universityId: updated.universityId,
        userIds: proposerIds,
        excludeUserId: actor.userId,
        type: 'NOTESHEET_FORWARDED',
        title: `Notesheet Forwarded (${refLabel})`,
        message: `${actor.role} forwarded "${updated.subject}" to ${updated.currentStepRole ?? 'next stage'}.`,
        targetUrl,
      });
    }

    return updated;
  }

  async softDelete(
    id: number,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<{ deleted: true; id: number }> {
    await this.dataSource.transaction(async (manager) => {
      const notesheet = await this.lockAndVerifyNotesheet(
        manager,
        id,
        scope,
        actor,
      );

      if (notesheet.status !== NotesheetStatus.DRAFT) {
        throw new BadRequestException(
          'Only DRAFT notesheets can be soft-deleted; submitted notesheets must remain auditable',
        );
      }

      if (
        notesheet.initiatorUserId !== actor.userId &&
        actor.role !== RoleCode.ADMIN
      ) {
        throw new ForbiddenException(
          'Only the initiator or an administrator can delete this draft',
        );
      }

      await manager.getRepository(Notesheet).softDelete({ id: notesheet.id });

      await this.auditService.log(
        {
          universityId: notesheet.universityId,
          userId: actor.userId,
          action: AuditAction.SOFT_DELETE,
          tableName: TABLE_NAMES.NOTESHEETS,
          recordId: notesheet.id,
          oldValues: {
            status: notesheet.status,
            subject: notesheet.subject,
          },
          newValues: {
            deletedAt: new Date().toISOString(),
            version: notesheet.version,
            actorRole: actor.role,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );
    });

    return { deleted: true, id };
  }

  private async generateOutwardNumber(
    manager: EntityManager,
    universityId: number,
    prefixCode: string,
    actorUserId: number,
  ): Promise<string> {
    return this.sequenceService.generateNextNumber(manager, {
      universityId,
      sequenceType: SequenceType.OUTWARD,
      prefix: `${prefixCode}-NOTESHEET`,
      actorUserId,
    });
  }

  async recordPayment(
    id: number,
    dto: RecordPaymentDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<Notesheet> {
    if (
      actor.role !== RoleCode.ACCOUNTS &&
      actor.role !== RoleCode.ADMIN
    ) {
      throw new ForbiddenException(
        'Only Accounts Department (ACCOUNTS) or System Admin can record payment disbursement',
      );
    }

    const cleanReference = dto.paymentReference.trim();
    if (!cleanReference) {
      throw new BadRequestException(
        'Payment / Voucher / UTR reference is required',
      );
    }

    const updated = await this.dataSource.transaction(async (manager) => {
      const notesheet = await this.lockAndVerifyNotesheet(
        manager,
        id,
        scope,
        actor,
      );

      if (!notesheet.hasFinancialExpenditure) {
        throw new BadRequestException(
          'Payment tracking is only applicable to financial notesheets',
        );
      }

      if (
        notesheet.status !== NotesheetStatus.APPROVED &&
        notesheet.status !== NotesheetStatus.COMPLETED
      ) {
        throw new BadRequestException(
          'Payment can only be recorded after Vice President final approval & sanction',
        );
      }

      if (notesheet.paymentStatus === NotesheetPaymentStatus.PAID) {
        throw new BadRequestException(
          `Duplicate payment blocked: payment has already been recorded${notesheet.paymentReference ? ` (Ref: ${notesheet.paymentReference})` : ''}`,
        );
      }

      const oldValues = {
        paymentStatus: notesheet.paymentStatus,
        paymentReference: notesheet.paymentReference,
        paidAt: notesheet.paidAt,
        paidByUserId: notesheet.paidByUserId,
      };

      const paidAt = new Date();
      notesheet.paymentStatus = NotesheetPaymentStatus.PAID;
      notesheet.paymentReference = cleanReference;
      notesheet.paidAt = paidAt;
      notesheet.paidByUserId = actor.userId;

      await manager.getRepository(Notesheet).save(notesheet);

      const noteRemarks = dto.remarks?.trim()
        ? `Payment recorded (Ref: ${cleanReference}) — ${dto.remarks.trim()}`
        : `Payment disbursed and verified (Voucher / UTR Ref: ${cleanReference})`;

      await this.recordHistory(manager, {
        universityId: notesheet.universityId,
        notesheetId: notesheet.id,
        action: NotesheetAction.PAYMENT_RECORDED,
        fromRole: actor.role,
        toRole: notesheet.currentStepRole ?? RoleCode.RO_OFFICE,
        version: notesheet.version,
        remarks: noteRemarks,
        changeSummary: {
          previousVersion: notesheet.version,
          newVersion: notesheet.version,
          changedFields: [
            {
              field: 'paymentStatus',
              label: 'Payment Status',
              before: oldValues.paymentStatus,
              after: `PAID (Ref: ${cleanReference})`,
            },
          ],
        },
        actedBy: actor.userId,
      });

      await this.auditService.log(
        {
          universityId: notesheet.universityId,
          userId: actor.userId,
          action: AuditAction.UPDATE,
          tableName: TABLE_NAMES.NOTESHEETS,
          recordId: notesheet.id,
          oldValues,
          newValues: {
            paymentStatus: NotesheetPaymentStatus.PAID,
            paymentReference: cleanReference,
            paidAt: paidAt.toISOString(),
            paidByUserId: actor.userId,
            actorRole: actor.role,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return notesheet;
    });

    const proposerIds = [
      updated.initiatorUserId,
      ...(updated.coInitiatorUserId ? [updated.coInitiatorUserId] : []),
    ];
    const refLabel = updated.outwardNumber ?? `#${updated.id}`;
    await this.notificationsService.notifyUsers({
      universityId: updated.universityId,
      userIds: proposerIds,
      excludeUserId: actor.userId,
      type: 'NOTESHEET_PAID',
      title: `Payment Completed (${refLabel})`,
      message: `Accounts Department recorded payment for "${updated.subject}" (Ref: ${cleanReference}).`,
      targetUrl: `/notesheets/${updated.id}`,
    });

    return this.findOne(id, scope, actor);
  }

  async recordRoInward(
    id: number,
    dto: RecordRoInwardDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<Notesheet> {
    if (actor.role !== RoleCode.RO_OFFICE) {
      throw new ForbiddenException(
        'Only Registrar Office (RO_OFFICE) can record an R.O Inward Number',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      const notesheet = await this.lockAndVerifyNotesheet(
        manager,
        id,
        scope,
        actor,
      );

      if (notesheet.status === NotesheetStatus.DRAFT) {
        throw new BadRequestException(
          'Draft notesheets must be submitted before an R.O Inward Number can be assigned',
        );
      }
      if (TERMINAL_NOTESHEET_STATUSES.has(notesheet.status)) {
        throw new BadRequestException(
          `Cannot modify R.O Inward Number on a notesheet in '${notesheet.status}' status`,
        );
      }

      const previousInward = notesheet.inwardNumber;
      const assigned = await this.assignRoInwardNumber(
        manager,
        notesheet,
        actor.userId,
        actor.role,
        notesheet.version,
        dto.roInwardNumber,
      );

      if (assigned !== previousInward) {
        await manager.getRepository(Notesheet).save(notesheet);
        await this.auditService.log(
          {
            universityId: notesheet.universityId,
            userId: actor.userId,
            action: AuditAction.UPDATE,
            tableName: TABLE_NAMES.NOTESHEETS,
            recordId: notesheet.id,
            oldValues: { inwardNumber: previousInward },
            newValues: { inwardNumber: assigned, actorRole: actor.role },
            ipAddress: meta?.ipAddress ?? null,
            userAgent: meta?.userAgent ?? null,
          },
          manager,
        );
      }
    });

    return this.findOne(id, scope, actor);
  }

  private async assignRoInwardNumber(
    manager: EntityManager,
    notesheet: Notesheet,
    actorUserId: number,
    actorRole: RoleCode,
    version: number,
    manualInwardNumber?: string,
  ): Promise<string> {
    const normalizedManual = manualInwardNumber?.trim().toUpperCase();
    if (notesheet.inwardNumber) {
      if (
        normalizedManual &&
        normalizedManual !== notesheet.inwardNumber.toUpperCase()
      ) {
        throw new BadRequestException(
          `Notesheet already has R.O Inward Number '${notesheet.inwardNumber}'`,
        );
      }
      return notesheet.inwardNumber;
    }

    let inwardNumber: string;
    let sourceLabel = 'generated';
    if (normalizedManual) {
      const existing = await manager.getRepository(Notesheet).findOne({
        where: {
          universityId: notesheet.universityId,
          inwardNumber: normalizedManual,
        },
        select: ['id'],
      });
      if (existing && existing.id !== notesheet.id) {
        throw new BadRequestException(
          `R.O Inward Number '${normalizedManual}' is already assigned to another notesheet`,
        );
      }
      inwardNumber = normalizedManual;
      sourceLabel = 'recorded';
    } else {
      const university = await manager
        .getRepository(University)
        .findOne({ where: { id: notesheet.universityId } });
      const universityCode = university?.code ?? 'ERP';
      inwardNumber = await this.sequenceService.generateNextNumber(manager, {
        universityId: notesheet.universityId,
        sequenceType: SequenceType.INWARD,
        prefix: `${universityCode}-RO-INWARD`,
        actorUserId,
      });
    }

    notesheet.inwardNumber = inwardNumber;

    await this.recordHistory(manager, {
      universityId: notesheet.universityId,
      notesheetId: notesheet.id,
      action: NotesheetAction.INWARD_ASSIGNED,
      fromRole: actorRole,
      toRole: actorRole,
      version,
      remarks: `RO Office ${sourceLabel} inward number ${inwardNumber}`,
      actedBy: actorUserId,
    });

    return inwardNumber;
  }

  private assertInwardBeforeVpForward(
    notesheet: Notesheet,
    targetRole: RoleCode | null,
    actorRole: RoleCode,
  ): void {
    assertCanRouteToVicePresident(actorRole, targetRole);
    if (
      targetRole === RoleCode.VICE_PRESIDENT &&
      actorRole !== RoleCode.VICE_PRESIDENT &&
      !notesheet.inwardNumber
    ) {
      throw new BadRequestException(
        'Registrar Office (RO_OFFICE) inward number must be assigned before forwarding to VICE_PRESIDENT',
      );
    }
  }

  private async recordHistory(
    manager: EntityManager,
    params: {
      universityId: number;
      notesheetId: number;
      action: NotesheetAction;
      fromRole: RoleCode | null;
      toRole: RoleCode | null;
      version: number;
      remarks: string | null;
      changeSummary?: NotesheetRevisionChangeSummary | null;
      actedBy: number;
    },
  ): Promise<NotesheetHistory> {
    const repo = manager.getRepository(NotesheetHistory);
    return repo.save(
      repo.create({
        ...params,
        changeSummary: params.changeSummary ?? null,
        actedAt: new Date(),
      }),
    );
  }

  private resolveTargetDepartmentId(
    requestedDepartmentId: number | undefined,
    actor: AuthenticatedUser,
    scope: TenantScope,
  ): number {
    if (
      !scope.isUniversityWide &&
      !scope.isSuperAdmin &&
      scope.accessScope !== AccessScope.ALL_ACADEMIC
    ) {
      if (scope.accessScope === AccessScope.INSTITUTE) {
        const resolvedInstDept =
          requestedDepartmentId ?? scope.departmentId ?? scope.instituteId;
        if (resolvedInstDept && resolvedInstDept > 0) {
          return resolvedInstDept;
        }
      }
      return scope.departmentId!;
    }

    const resolved =
      requestedDepartmentId ?? actor.departmentId ?? actor.officeId ?? actor.instituteId;
    if (!resolved || resolved <= 0) {
      throw new BadRequestException(
        'departmentId is required when user has no default department or office',
      );
    }
    return resolved;
  }

  private async loadDepartmentInUniversity(
    departmentId: number,
    universityId: number,
    label: string,
  ): Promise<Department> {
    const dept = await this.departmentRepository.findOne({
      where: { id: departmentId, universityId, isActive: true },
    });
    if (!dept) {
      throw new NotFoundException(
        `${label} #${departmentId} was not found in your university`,
      );
    }
    return dept;
  }

  private async resolveInstitute(
    requestedInstituteId: number | undefined,
    department: Department,
    universityId: number,
  ): Promise<Department | null> {
    if (requestedInstituteId) {
      return this.loadDepartmentInUniversity(
        requestedInstituteId,
        universityId,
        'Institute',
      );
    }
    if (department.parentId) {
      return this.loadDepartmentInUniversity(
        department.parentId,
        universityId,
        'Institute',
      );
    }
    if (department.type === DepartmentType.INSTITUTE) {
      return department;
    }
    return null;
  }

  private async assertRelatedNotesheetExists(
    relatedNotesheetId: number,
    scope: TenantScope,
  ): Promise<void> {
    const related = await this.notesheetRepository.findOne({
      where: { id: relatedNotesheetId, universityId: scope.universityId },
      select: ['id', 'universityId', 'departmentId', 'visibility'],
    });
    if (!related) {
      throw new NotFoundException(
        `Related notesheet #${relatedNotesheetId} was not found in your university`,
      );
    }
    assertEntityInScope(scope, related, 'Related notesheet');
  }

  private normalizeFundTransferDetails(
    raw: FundTransferDetailsDto | null | undefined,
  ): FundTransferDetails | null {
    if (!raw) return null;
    const cleaned: FundTransferDetails = {
      beneficiaryName: raw.beneficiaryName?.trim() || null,
      accountNumber: raw.accountNumber?.trim() || null,
      accountType: raw.accountType || null,
      bankBranchName: raw.bankBranchName?.trim() || null,
      ifscCode: raw.ifscCode?.trim().toUpperCase() || null,
      purpose: raw.purpose?.trim() || null,
      concernedPersonContact: raw.concernedPersonContact?.trim() || null,
      policyRateReference: raw.policyRateReference?.trim() || null,
    };
    const hasAnyValue = Object.values(cleaned).some(
      (val) => val !== null && val !== '',
    );
    return hasAnyValue ? cleaned : null;
  }

  private prepareItems(items: CreateNotesheetItemDto[]): {
    builtItems: BuiltNotesheetItemRow[];
    computedTotal: number;
  } {
    const { builtItems, breakdown } = buildAndCalculateItems(items);
    return { builtItems, computedTotal: breakdown.grandTotal };
  }

  private assertCanUseDirectToRegistrar(
    actor: AuthenticatedUser,
    homeDepartmentId: number,
    targetUnit: Department | null,
  ): void {
    const hasPermission =
      actor.role === RoleCode.ADMIN ||
      actor.canRouteDirectRegistrar === true ||
      Boolean(targetUnit?.allowDirectRegistrar);
    if (!hasPermission) {
      throw new ForbiddenException(
        'Direct to Registrar Office routing requires explicit Direct-to-Registrar permission or an authorized Committee / Central Unit',
      );
    }

    const isCrossUnitOrCommittee = Boolean(
      targetUnit &&
        (targetUnit.id !== homeDepartmentId || targetUnit.allowDirectRegistrar),
    );
    if (!isCrossUnitOrCommittee) {
      throw new ForbiddenException(
        'Standard home-department proposals require HOD/HOI review and cannot bypass to Registrar Office',
      );
    }
  }

  private async loadActiveCoInitiator(
    userId: number,
    actorUserId: number,
    universityId: number,
  ): Promise<User> {
    if (userId === actorUserId) {
      throw new BadRequestException(
        'Co-Initiator must be a different user than the primary initiator',
      );
    }
    const user = await this.dataSource.getRepository(User).findOne({
      where: { id: userId, universityId, isActive: true },
    });
    if (!user) {
      throw new NotFoundException(
        `Co-Initiator user #${userId} was not found or is inactive in your university`,
      );
    }
    return user;
  }

  private async lockAndVerifyNotesheet(
    manager: EntityManager,
    id: number,
    scope: TenantScope,
    actor?: AuthenticatedUser,
  ): Promise<Notesheet> {
    const notesheet = await manager
      .getRepository(Notesheet)
      .createQueryBuilder('notesheet')
      .setLock('pessimistic_write')
      .where('notesheet.id = :id', { id })
      .andWhere('notesheet.universityId = :universityId', {
        universityId: scope.universityId,
      })
      .getOne();

    if (!notesheet) {
      throw new NotFoundException(`Notesheet #${id} not found`);
    }

    const withContext = await manager.getRepository(Notesheet).findOne({
      where: { id: notesheet.id, universityId: scope.universityId },
      relations: { institute: true, department: true, history: true },
    });
    if (withContext) {
      notesheet.institute = withContext.institute;
      notesheet.department = withContext.department;
      assertNotesheetScopeAccess(scope, withContext, actor, 'Notesheet');
      assertEntityEffectiveFrom(scope, withContext, 'Notesheet');
    } else {
      assertNotesheetScopeAccess(scope, notesheet, actor, 'Notesheet');
      assertEntityEffectiveFrom(scope, notesheet, 'Notesheet');
    }
    return notesheet;
  }

  private async resolveOutwardPrefixCode(
    manager: EntityManager,
    notesheet: Notesheet,
  ): Promise<string> {
    const targetDeptId = notesheet.instituteId ?? notesheet.departmentId;
    const dept = await manager
      .getRepository(Department)
      .findOne({ where: { id: targetDeptId, universityId: notesheet.universityId } });

    return dept?.code ?? 'NOTESHEET';
  }
}
