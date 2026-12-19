import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import {
  DataSource,
  IsNull,
  Not,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import {
  NOTESHEET_WORKFLOW_ORDER,
  TABLE_NAMES,
} from '../../common/constants';
import {
  AccessScope,
  AuditAction,
  DepartmentType,
  RoleCode,
} from '../../common/enums';
import {
  AuthenticatedUser,
  RequestMeta,
  TenantScope,
} from '../../common/interfaces';
import {
  assertTenantUserQuota,
  buildTenantPortalLoginUrl,
  escapeLikePattern,
  generateStrongTemporaryPassword,
  getDefaultAccessScopeForRole,
  getTenantUserQuotaStatus,
  normalizeUserPermissions,
  type OneTimeCredentialExportItem,
  UserModulePermissions,
} from '../../common/utils';
import { AuditService } from '../audit-logs';
import { NotificationsService } from '../notifications';
import {
  AuditLog,
  Department,
  ProfileChangeRequest,
  ProfileChangeRequestCategory,
  ProfileChangeRequestStatus,
  Role,
  University,
  User,
  UserAssignmentHistory,
} from '../core/entities';
import { Notesheet, NotesheetHistory } from '../notesheets/entities';
import { formatChangeSummaryReadable } from '../notesheets/helpers/notesheet-approval.helper';
import {
  CreateAdminDepartmentDto,
  CreateAdminStudentDto,
  CreateAdminUserDto,
  GetAdminActivityReportQueryDto,
  ListAdminAuditLogsQueryDto,
  ListAdminDepartmentsQueryDto,
  ListAdminNotesheetHistoryQueryDto,
  ListAdminProfileChangeRequestsQueryDto,
  ListAdminStudentsQueryDto,
  ListAdminUsersQueryDto,
  GetAdminTicketsWorkReportQueryDto,
  UpdateAdminDepartmentDto,
  UpdateAdminProfileChangeRequestDto,
  UpdateAdminStudentDto,
  UpdateAdminUserDto,
} from './dto/admin.dto';
import {
  ParsedCsvRow,
  ParsedStaffUserCsvRow,
} from './helpers/csv-import.helper';
import { serializeCsv } from './helpers/csv-export.helper';

const MAX_CSV_EXPORT_ROWS = 5000;

export interface AdminCsvExportResult {
  csv: string;
  filename: string;
  rowCount: number;
}

export type ActivityReportCategory =
  | 'LOGIN'
  | 'ADMIN_ACTION'
  | 'NOTESHEET_CHANGE';

export interface AdminUserLoginSummaryRow {
  userId: number;
  fullName: string;
  email: string;
  employeeCode: string | null;
  roleCode: RoleCode | null;
  roleName: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  isActive: boolean;
  totalLogins: number;
  lastLoginAt: Date | null;
  totalChangesLogged: number;
}

export interface AdminActivityFeedRow {
  id: string;
  source: 'audit_logs' | 'notesheet_history';
  timestamp: Date;
  actorUserId: number | null;
  actorName: string;
  actorEmail: string | null;
  actorRole: RoleCode | null;
  category: ActivityReportCategory;
  action: string;
  targetLabel: string;
  details: string;
  notesheetId: number | null;
  outwardNumber: string | null;
  ipAddress: string | null;
}

export interface AdminActivityReportResult {
  filters: {
    fromDate: string | null;
    toDate: string | null;
    userId: number | null;
    roleCode: RoleCode | null;
    actionType: 'ALL' | ActivityReportCategory;
    search: string | null;
  };
  kpis: {
    totalLoginsInPeriod: number;
    activeUsersLoggedIn: number;
    totalChangesLogged: number;
    topActiveUser: {
      userId: number;
      fullName: string;
      email: string;
      roleCode: RoleCode | null;
      activityCount: number;
      loginCount: number;
      changeCount: number;
    } | null;
  };
  userLoginSummary: AdminUserLoginSummaryRow[];
  activityFeed: AdminActivityFeedRow[];
}

export interface AdminItMemberWorkRow {
  assigneeUserId: number | null;
  fullName: string;
  email: string | null;
  roleCode: RoleCode | null;
  totalAssigned: number;
  openCount: number;
  inProgressCount: number;
  resolvedCount: number;
  rejectedCount: number;
  avgResolutionHours: number | null;
  byCategory: Record<ProfileChangeRequestCategory, number>;
}

export interface AdminTicketsWorkReportResult {
  filters: {
    fromDate: string | null;
    toDate: string | null;
    assignedToUserId: number | null;
    category: string | null;
  };
  kpis: {
    totalTickets: number;
    openTickets: number;
    inProgressTickets: number;
    resolvedTickets: number;
    rejectedTickets: number;
    unassignedTickets: number;
    avgResolutionHours: number | null;
  };
  memberSummary: AdminItMemberWorkRow[];
  categoryBreakdown: Array<{
    category: string;
    total: number;
    resolved: number;
    pending: number;
  }>;
}

export interface AdminOverviewResult {
  roles: Role[];
  departments: Department[];
  users: PaginatedAdminResult<AdminSafeUser>;
  systemInfo: Record<string, unknown>;
}

export interface AdminSafeUserOrgUnit {
  id: number;
  code: string;
  name: string;
  type: DepartmentType;
}

export interface AdminSafeUser {
  id: number;
  universityId: number;
  roleId: number;
  instituteId: number | null;
  departmentId: number | null;
  officeId: number | null;
  accessScope: AccessScope;
  permissions: UserModulePermissions;
  assignmentEffectiveFrom: Date | null;
  canViewPriorHistory: boolean;
  canRouteDirectRegistrar: boolean;
  employeeCode: string | null;
  enrollmentNo: string | null;
  fullName: string;
  email: string;
  designation: string | null;
  program: string | null;
  phone: string | null;
  mobileNumber: string | null;
  photoUrl: string | null;
  gender: string | null;
  bloodGroup: string | null;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  menteeCount: number;
  activeMenteeCount: number;
  role: {
    id: number;
    code: RoleCode;
    name: string;
    hierarchyLevel: number;
  } | null;
  institute: AdminSafeUserOrgUnit | null;
  department: AdminSafeUserOrgUnit | null;
  office: AdminSafeUserOrgUnit | null;
  credential?: OneTimeCredentialExportItem;
}

export interface AdminSafeStudentMentor {
  id: number;
  fullName: string;
  email: string;
  designation: string | null;
  roleCode: RoleCode | null;
  roleName: string | null;
  departmentName: string | null;
  isActive?: boolean;
  menteeCount?: number;
  activeMenteeCount?: number;
}

export type AdminStudentMentorStatus =
  | 'ASSIGNED'
  | 'UNASSIGNED'
  | 'INACTIVE_MENTOR';

export interface AdminSafeStudent {
  id: number;
  universityId: number;
  fullName: string;
  enrollmentNo: string | null;
  email: string;
  phone: string | null;
  semester: number | null;
  batchYear: string | null;
  program: string | null;
  isActive: boolean;
  instituteId: number | null;
  departmentId: number | null;
  counselorId: number | null;
  mentorStatus: AdminStudentMentorStatus;
  institute: AdminSafeUserOrgUnit | null;
  department: AdminSafeUserOrgUnit | null;
  mentor: AdminSafeStudentMentor | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  credential?: OneTimeCredentialExportItem;
}

export interface BulkStudentImportSummary {
  totalRows: number;
  createdCount: number;
  skippedCount: number;
  errorCount: number;
  createdCredentials: OneTimeCredentialExportItem[];
  created: Array<{
    rowNumber: number;
    enrollmentNo: string;
    fullName: string;
    email: string;
  }>;
  skipped: Array<{
    rowNumber: number;
    enrollmentNo: string;
    email: string;
    reason: string;
  }>;
  errors: Array<{
    rowNumber: number;
    enrollmentNo: string;
    email: string;
    reason: string;
  }>;
}

export interface BulkUserImportSummary {
  totalRows: number;
  createdCount: number;
  skippedCount: number;
  errorCount: number;
  createdCredentials: OneTimeCredentialExportItem[];
  skipped: Array<{
    rowNumber: number;
    email: string;
    reason: string;
  }>;
  errors: Array<{
    rowNumber: number;
    email: string;
    reason: string;
  }>;
}

export interface PaginatedAdminResult<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

@Injectable()
export class AdminService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(UserAssignmentHistory)
    private readonly assignmentHistoryRepository: Repository<UserAssignmentHistory>,
    @InjectRepository(ProfileChangeRequest)
    private readonly profileChangeRequestRepository: Repository<ProfileChangeRequest>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,
    @InjectRepository(University)
    private readonly universityRepository: Repository<University>,
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
    @InjectRepository(NotesheetHistory)
    private readonly historyRepository: Repository<NotesheetHistory>,
    @InjectRepository(Notesheet)
    private readonly notesheetRepository: Repository<Notesheet>,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private toUnitSummary(
    unit: Department | null | undefined,
  ): AdminSafeUserOrgUnit | null {
    return unit
      ? {
          id: unit.id,
          code: unit.code,
          name: unit.name,
          type: unit.type,
        }
      : null;
  }

  private async getMenteeCountsByMentorId(
    universityId: number,
    mentorIds?: number[],
  ): Promise<Map<number, { total: number; active: number }>> {
    const map = new Map<number, { total: number; active: number }>();
    if (mentorIds && mentorIds.length === 0) {
      return map;
    }

    const qb = this.userRepository
      .createQueryBuilder('student')
      .innerJoin('student.role', 'role', 'role.code = :studentRole', {
        studentRole: RoleCode.STUDENT,
      })
      .select('student.counselorId', 'counselorId')
      .addSelect('COUNT(student.id)', 'totalCount')
      .addSelect(
        'SUM(CASE WHEN student.isActive = 1 THEN 1 ELSE 0 END)',
        'activeCount',
      )
      .where('student.universityId = :universityId', { universityId })
      .andWhere('student.counselorId IS NOT NULL');

    if (mentorIds && mentorIds.length > 0) {
      qb.andWhere('student.counselorId IN (:...mentorIds)', { mentorIds });
    }

    const rawRows = await qb.groupBy('student.counselorId').getRawMany<{
      counselorId: number | string;
      totalCount: string;
      activeCount: string;
    }>();

    for (const row of rawRows) {
      const mentorId = Number(row.counselorId);
      if (!mentorId) continue;
      map.set(mentorId, {
        total: Number(row.totalCount ?? 0) || 0,
        active: Number(row.activeCount ?? 0) || 0,
      });
    }

    return map;
  }

  private toSafeUser(
    user: User,
    menteeCounts?: { total: number; active: number },
  ): AdminSafeUser {
    const roleCode = user.role?.code ?? RoleCode.FACULTY;
    return {
      id: user.id,
      universityId: user.universityId,
      roleId: user.roleId,
      instituteId: user.instituteId ?? null,
      departmentId: user.departmentId ?? null,
      officeId: user.officeId ?? null,
      accessScope: user.accessScope ?? getDefaultAccessScopeForRole(roleCode),
      permissions: normalizeUserPermissions(user.permissions, roleCode),
      assignmentEffectiveFrom: user.assignmentEffectiveFrom ?? user.createdAt ?? null,
      canViewPriorHistory: Boolean(user.canViewPriorHistory),
      canRouteDirectRegistrar: Boolean(user.canRouteDirectRegistrar),
      employeeCode: user.employeeCode,
      enrollmentNo: user.enrollmentNo,
      fullName: user.fullName,
      email: user.email,
      designation: user.designation,
      program: user.program,
      phone: user.phone,
      mobileNumber: user.mobileNumber ?? user.phone ?? null,
      photoUrl: user.photoUrl,
      gender: user.gender,
      bloodGroup: user.bloodGroup,
      isActive: user.isActive,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      menteeCount: menteeCounts?.total ?? 0,
      activeMenteeCount: menteeCounts?.active ?? 0,
      role: user.role
        ? {
            id: user.role.id,
            code: user.role.code,
            name: user.role.name,
            hierarchyLevel: user.role.hierarchyLevel,
          }
        : null,
      institute: this.toUnitSummary(user.institute),
      department: this.toUnitSummary(user.department),
      office: this.toUnitSummary(user.office),
    };
  }

  private async resolveRoleInTenant(
    roleId: number,
    universityId: number,
  ): Promise<Role> {
    const role = await this.roleRepository.findOne({
      where: [
        { id: roleId, universityId },
        { id: roleId, universityId: IsNull() },
      ],
    });
    if (!role) {
      throw new NotFoundException(`Role #${roleId} not found`);
    }
    return role;
  }

  private async resolveDepartmentInTenant(
    departmentId: number,
    universityId: number,
  ): Promise<Department> {
    const dept = await this.departmentRepository.findOne({
      where: { id: departmentId, universityId },
    });
    if (!dept) {
      throw new NotFoundException(`Organizational unit #${departmentId} not found`);
    }
    return dept;
  }

  private async resolveScopeAndUnits(params: {
    role: Role;
    universityId: number;
    accessScope: AccessScope;
    instituteId: number | null;
    departmentId: number | null;
    officeId: number | null;
  }): Promise<{
    institute: Department | null;
    department: Department | null;
    office: Department | null;
  }> {
    const { role, universityId, accessScope, instituteId, departmentId, officeId } =
      params;

    if (
      role.code !== RoleCode.ADMIN &&
      accessScope === AccessScope.INSTITUTE &&
      !instituteId
    ) {
      throw new BadRequestException(
        'Access Scope Specific Institute requires selecting an institute.',
      );
    }
    if (
      role.code !== RoleCode.ADMIN &&
      accessScope === AccessScope.DEPARTMENT &&
      !departmentId
    ) {
      throw new BadRequestException(
        'Access Scope Specific Department requires selecting a department.',
      );
    }
    if (
      role.code !== RoleCode.ADMIN &&
      accessScope === AccessScope.OFFICE_BRANCH &&
      !officeId
    ) {
      throw new BadRequestException(
        'Access Scope Specific Office / Branch requires selecting an office or branch.',
      );
    }

    const [institute, department, office] = await Promise.all([
      instituteId
        ? this.resolveDepartmentInTenant(instituteId, universityId)
        : Promise.resolve(null),
      departmentId
        ? this.resolveDepartmentInTenant(departmentId, universityId)
        : Promise.resolve(null),
      officeId
        ? this.resolveDepartmentInTenant(officeId, universityId)
        : Promise.resolve(null),
    ]);

    return { institute, department, office };
  }

  private buildFilteredUsersQuery(
    query: ListAdminUsersQueryDto,
    universityId: number,
  ) {
    const qb = this.userRepository
      .createQueryBuilder('user')
      .leftJoin('user.role', 'role')
      .leftJoin('user.institute', 'institute')
      .leftJoin('user.department', 'department')
      .leftJoin('user.office', 'office')
      .select([
        'user.id',
        'user.universityId',
        'user.roleId',
        'user.instituteId',
        'user.departmentId',
        'user.officeId',
        'user.accessScope',
        'user.permissions',
        'user.assignmentEffectiveFrom',
        'user.canViewPriorHistory',
        'user.canRouteDirectRegistrar',
        'user.employeeCode',
        'user.enrollmentNo',
        'user.fullName',
        'user.email',
        'user.designation',
        'user.program',
        'user.phone',
        'user.mobileNumber',
        'user.photoUrl',
        'user.gender',
        'user.bloodGroup',
        'user.isActive',
        'user.lastLoginAt',
        'user.createdAt',
        'user.updatedAt',
        'role.id',
        'role.code',
        'role.name',
        'role.hierarchyLevel',
        'institute.id',
        'institute.code',
        'institute.name',
        'institute.type',
        'department.id',
        'department.code',
        'department.name',
        'department.type',
        'office.id',
        'office.code',
        'office.name',
        'office.type',
      ])
      .where('user.universityId = :universityId', { universityId })
      .andWhere('user.isSuperAdmin = :isSuperAdmin', { isSuperAdmin: false })
      .andWhere('(role.code IS NULL OR role.code != :excludedStudentRole)', {
        excludedStudentRole: RoleCode.STUDENT,
      })
      .andWhere('(role.code IS NULL OR role.code != :excludedSuperAdminRole)', {
        excludedSuperAdminRole: RoleCode.SUPER_ADMIN,
      })
      .andWhere(
        "UPPER(COALESCE(user.employee_code, '')) NOT LIKE 'JMG-SADM-%'",
      )
      .andWhere(
        "LOWER(COALESCE(user.full_name, '')) != 'jay murlidhar group super admin'",
      );

    if (query.roleId) {
      qb.andWhere('user.roleId = :roleId', { roleId: query.roleId });
    }
    if (query.departmentId) {
      qb.andWhere(
        '(user.departmentId = :departmentId OR user.instituteId = :departmentId OR user.officeId = :departmentId)',
        { departmentId: query.departmentId },
      );
    }
    if (query.isActive !== undefined) {
      qb.andWhere('user.isActive = :isActive', { isActive: query.isActive });
    }
    if (query.mentorStatus) {
      qb.leftJoin('user.counselor', 'counselor');
      if (query.mentorStatus === 'UNASSIGNED') {
        qb.andWhere('(user.counselorId IS NULL OR counselor.id IS NULL)');
      } else if (query.mentorStatus === 'INACTIVE') {
        qb.andWhere(
          '(user.counselorId IS NOT NULL AND (counselor.id IS NULL OR counselor.isActive = :mentorInactiveFlag))',
          { mentorInactiveFlag: false },
        );
      } else if (query.mentorStatus === 'ASSIGNED') {
        qb.andWhere(
          '(counselor.id IS NOT NULL AND counselor.isActive = :mentorActiveFlag)',
          { mentorActiveFlag: true },
        );
      }
    }
    if (query.search?.trim()) {
      const search = `%${escapeLikePattern(query.search.trim())}%`;
      qb.andWhere(
        "(user.fullName LIKE :search ESCAPE '\\\\' OR user.email LIKE :search ESCAPE '\\\\' OR user.employeeCode LIKE :search ESCAPE '\\\\' OR user.designation LIKE :search ESCAPE '\\\\')",
        { search },
      );
    }

    return qb;
  }

  async listUsers(
    query: ListAdminUsersQueryDto,
    scope: TenantScope,
  ): Promise<PaginatedAdminResult<AdminSafeUser>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;

    const qb = this.buildFilteredUsersQuery(query, scope.universityId)
      .orderBy('user.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const menteeCountMap = await this.getMenteeCountsByMentorId(
      scope.universityId,
      rows.map((u) => u.id),
    );
    return {
      data: rows.map((u) => this.toSafeUser(u, menteeCountMap.get(u.id))),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async exportUsersCsv(
    query: ListAdminUsersQueryDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<AdminCsvExportResult> {
    const rows = await this.buildFilteredUsersQuery(query, scope.universityId)
      .orderBy('user.id', 'ASC')
      .take(MAX_CSV_EXPORT_ROWS)
      .getMany();

    const menteeCountMap = await this.getMenteeCountsByMentorId(
      scope.universityId,
      rows.map((u) => u.id),
    );

    const csv = serializeCsv<User>(
      [
        { header: 'Employee Code', value: (u) => u.employeeCode ?? '' },
        { header: 'Full Name', value: (u) => u.fullName },
        { header: 'Official Email', value: (u) => u.email },
        { header: 'Role', value: (u) => u.role?.name ?? u.role?.code ?? '' },
        { header: 'Designation', value: (u) => u.designation ?? '' },
        {
          header: 'Institute',
          value: (u) =>
            u.institute ? `${u.institute.name} (${u.institute.code})` : '',
        },
        {
          header: 'Department',
          value: (u) =>
            u.department ? `${u.department.name} (${u.department.code})` : '',
        },
        {
          header: 'Office',
          value: (u) =>
            u.office ? `${u.office.name} (${u.office.code})` : '',
        },
        {
          header: 'Assigned Mentees Count',
          value: (u) => menteeCountMap.get(u.id)?.total ?? 0,
        },
        {
          header: 'Status',
          value: (u) => (u.isActive ? 'Active' : 'Inactive'),
        },
        {
          header: 'Created At',
          value: (u) => (u.createdAt ? u.createdAt.toISOString() : ''),
        },
      ],
      rows,
    );

    const dateTag = new Date().toISOString().slice(0, 10);
    await this.auditService.log({
      universityId: scope.universityId,
      userId: actor.userId,
      action: AuditAction.UPDATE,
      tableName: TABLE_NAMES.USERS,
      recordId: actor.userId,
      newValues: {
        event: 'CSV_EXPORT',
        target: 'STAFF_USERS',
        rowCount: rows.length,
        truncated: rows.length >= MAX_CSV_EXPORT_ROWS,
        filters: {
          search: query.search?.trim() || null,
          roleId: query.roleId ?? null,
          departmentId: query.departmentId ?? null,
          isActive: query.isActive ?? null,
        },
      },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return {
      csv,
      filename: `staff_users_export_${dateTag}.csv`,
      rowCount: rows.length,
    };
  }

  async createUser(
    dto: CreateAdminUserDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<AdminSafeUser> {
    await assertTenantUserQuota(this.dataSource, scope.universityId, 1);
    const email = dto.email.trim().toLowerCase();
    const role = await this.resolveRoleInTenant(dto.roleId, scope.universityId);
    if (role.code === RoleCode.SUPER_ADMIN) {
      throw new BadRequestException(
        'Platform SUPER_ADMIN accounts cannot be assigned through university user management',
      );
    }
    const accessScope = dto.accessScope ?? getDefaultAccessScopeForRole(role.code);
    const permissions = normalizeUserPermissions(dto.permissions, role.code);

    const requestedInstituteId =
      dto.instituteId !== undefined ? dto.instituteId : dto.institute_id;
    const requestedDepartmentId =
      dto.departmentId !== undefined ? dto.departmentId : dto.department_id;
    const requestedOfficeId =
      dto.officeId !== undefined ? dto.officeId : dto.office_id;

    const { institute, department, office } = await this.resolveScopeAndUnits({
      role,
      universityId: scope.universityId,
      accessScope,
      instituteId: requestedInstituteId ?? null,
      departmentId: requestedDepartmentId ?? null,
      officeId: requestedOfficeId ?? null,
    });

    const existingEmail = await this.userRepository.findOne({
      where: { universityId: scope.universityId, email },
    });
    if (existingEmail) {
      throw new ConflictException(
        `A user with email '${email}' already exists`,
      );
    }

    const employeeCode = dto.employeeCode?.trim() || null;
    if (employeeCode) {
      const existingCode = await this.userRepository.findOne({
        where: { universityId: scope.universityId, employeeCode },
      });
      if (existingCode) {
        throw new ConflictException(
          `Employee code '${employeeCode}' is already assigned`,
        );
      }
    }

    const effectivePassword =
      dto.autoGeneratePassword === true || !dto.password?.trim()
        ? generateStrongTemporaryPassword(12)
        : dto.password.trim();
    const passwordHash = await bcrypt.hash(effectivePassword, 10);
    const now = new Date();

    const createdId = await this.dataSource.transaction(async (manager) => {
      const userRepo = manager.getRepository(User);
      const saved = await userRepo.save(
        userRepo.create({
          universityId: scope.universityId,
          roleId: role.id,
          instituteId: institute?.id ?? null,
          departmentId: department?.id ?? null,
          officeId: office?.id ?? null,
          accessScope,
          permissions,
          assignmentEffectiveFrom: now,
          canViewPriorHistory: dto.canViewPriorHistory ?? false,
          canRouteDirectRegistrar: dto.canRouteDirectRegistrar ?? false,
          employeeCode,
          enrollmentNo: dto.enrollmentNo?.trim() || null,
          fullName: dto.fullName.trim(),
          email,
          passwordHash,
          designation: dto.designation?.trim() || null,
          program: dto.program?.trim() || null,
          phone: dto.phone?.trim() || null,
          mobileNumber: dto.mobileNumber?.trim() || dto.phone?.trim() || null,
          photoUrl: dto.photoUrl?.trim() || null,
          gender: dto.gender?.trim() || null,
          bloodGroup: dto.bloodGroup?.trim() || null,
          isActive: dto.isActive ?? true,
        }),
      );

      await manager.getRepository(UserAssignmentHistory).save(
        manager.getRepository(UserAssignmentHistory).create({
          universityId: scope.universityId,
          userId: saved.id,
          changedBy: actor.impersonatedBy ? null : actor.userId,
          oldRoleId: null,
          newRoleId: saved.roleId,
          oldRoleCode: null,
          newRoleCode: role.code,
          oldAccessScope: null,
          newAccessScope: saved.accessScope,
          oldInstituteId: null,
          newInstituteId: saved.instituteId,
          oldDepartmentId: null,
          newDepartmentId: saved.departmentId,
          oldOfficeId: null,
          newOfficeId: saved.officeId,
          oldPermissions: null,
          newPermissions: saved.permissions,
          effectiveFrom: now,
          reason: 'Initial account assignment',
        }),
      );

      await this.auditService.log(
        {
          universityId: scope.universityId,
          userId: actor.userId,
          action: AuditAction.CREATE,
          tableName: TABLE_NAMES.USERS,
          recordId: saved.id,
          newValues: {
            event: 'PASSWORD_CREATED',
            actionType: 'USER_CREATED',
            targetUserId: saved.id,
            targetUserName: saved.fullName,
            targetUserEmail: saved.email,
            targetRoleCode: role.code,
            changedByUserId: actor.userId,
            changedByName: actor.fullName,
            changedByRole: actor.role,
            fullName: saved.fullName,
            email: saved.email,
            employeeCode: saved.employeeCode,
            roleId: saved.roleId,
            roleCode: role.code,
            instituteId: saved.instituteId,
            instituteCode: institute?.code ?? null,
            departmentId: saved.departmentId,
            departmentCode: department?.code ?? null,
            officeId: saved.officeId,
            officeCode: office?.code ?? null,
            accessScope: saved.accessScope,
            permissions: saved.permissions,
            assignmentEffectiveFrom: saved.assignmentEffectiveFrom,
            canViewPriorHistory: saved.canViewPriorHistory,
            canRouteDirectRegistrar: saved.canRouteDirectRegistrar,
            isActive: saved.isActive,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return saved.id;
    });

    const created = await this.userRepository.findOne({
      where: { id: createdId },
      relations: {
        university: true,
        role: true,
        institute: true,
        department: true,
        office: true,
      },
    });
    if (!created) {
      throw new NotFoundException(`User #${createdId} not found`);
    }

    const deptLabel =
      [
        created.institute?.name ?? created.institute?.code,
        created.department?.name ?? created.department?.code,
        created.office?.name ?? created.office?.code,
      ]
        .filter(Boolean)
        .join(' / ') || 'University-wide';
    const uniLabel = created.university
      ? `${created.university.name} (${created.university.code})`
      : actor.universityName || actor.universityCode || 'University';
    const portalUrl = created.university?.slug
      ? buildTenantPortalLoginUrl(created.university.slug)
      : buildTenantPortalLoginUrl('ssiu');

    return {
      ...this.toSafeUser(created),
      credential: {
        university: uniLabel,
        name: created.fullName,
        email: created.email,
        role: created.role?.name ?? created.role?.code ?? 'User',
        department: deptLabel,
        portalUrl,
        temporaryPassword: effectivePassword,
      },
    };
  }

  async bulkImportUsers(
    rawRows: ParsedStaffUserCsvRow[],
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<BulkUserImportSummary> {
    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      throw new BadRequestException(
        'No user rows found in CSV file or payload',
      );
    }
    if (rawRows.length > 500) {
      throw new BadRequestException(
        'Maximum 500 user rows can be imported in a single batch',
      );
    }

    const [university, roles, departments, existingUsers, quotaStatus] =
      await Promise.all([
        this.universityRepository.findOne({ where: { id: scope.universityId } }),
        this.listRoles(scope),
        this.departmentRepository.find({
          where: { universityId: scope.universityId, isActive: true },
        }),
        this.userRepository.find({
          where: { universityId: scope.universityId },
          select: ['id', 'email', 'employeeCode'],
        }),
        getTenantUserQuotaStatus(this.dataSource, scope.universityId),
      ]);

    const roleByCode = new Map(roles.map((r) => [r.code.toUpperCase(), r]));
    const unitByCode = new Map(
      departments.map((d) => [d.code.trim().toUpperCase(), d]),
    );
    const existingEmails = new Set(
      existingUsers.map((u) => u.email.trim().toLowerCase()),
    );
    const existingEmpCodes = new Set(
      existingUsers
        .map((u) => u.employeeCode?.trim().toUpperCase())
        .filter((v): v is string => Boolean(v)),
    );

    const createdCredentials: OneTimeCredentialExportItem[] = [];
    const skipped: BulkUserImportSummary['skipped'] = [];
    const errors: BulkUserImportSummary['errors'] = [];
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    const uniLabel = university
      ? `${university.name} (${university.code})`
      : actor.universityName || 'University';
    const portalUrl = buildTenantPortalLoginUrl(university?.slug || 'ssiu');

    for (let idx = 0; idx < rawRows.length; idx += 1) {
      const row = rawRows[idx];
      const rowNumber = row.rowNumber ?? idx + 2;
      const fullName = (row.fullName ?? '').trim();
      const email = (row.email ?? '').trim().toLowerCase();
      const roleCodeRaw = (row.roleCode ?? 'FACULTY').trim().toUpperCase();

      if (!fullName || !email) {
        errors.push({
          rowNumber,
          email: email || '—',
          reason: 'Missing required fields (full_name, email)',
        });
        continue;
      }

      if (!emailPattern.test(email)) {
        errors.push({
          rowNumber,
          email,
          reason: `Invalid email format '${email}'`,
        });
        continue;
      }

      if (existingEmails.has(email)) {
        skipped.push({
          rowNumber,
          email,
          reason: `Email '${email}' already exists`,
        });
        continue;
      }

      const role = roleByCode.get(roleCodeRaw);
      if (!role || role.code === RoleCode.SUPER_ADMIN) {
        errors.push({
          rowNumber,
          email,
          reason: `Unknown role_code '${roleCodeRaw}'`,
        });
        continue;
      }

      const empCode = row.employeeCode?.trim() || null;
      if (empCode && existingEmpCodes.has(empCode.toUpperCase())) {
        skipped.push({
          rowNumber,
          email,
          reason: `Employee code '${empCode}' already exists`,
        });
        continue;
      }

      if (
        quotaStatus.maxUsers > 0 &&
        quotaStatus.currentUsers + createdCredentials.length >=
          quotaStatus.maxUsers
      ) {
        errors.push({
          rowNumber,
          email,
          reason: `Plan user quota limit reached (${quotaStatus.currentUsers + createdCredentials.length} / ${quotaStatus.maxUsers} users on ${quotaStatus.planName} plan)`,
        });
        continue;
      }

      const inst = row.instituteCode
        ? unitByCode.get(row.instituteCode.trim().toUpperCase()) ?? null
        : null;
      const dept = row.departmentCode
        ? unitByCode.get(row.departmentCode.trim().toUpperCase()) ?? null
        : null;
      const office = row.officeCode
        ? unitByCode.get(row.officeCode.trim().toUpperCase()) ?? null
        : null;

      if (row.instituteCode && !inst) {
        errors.push({
          rowNumber,
          email,
          reason: `Unknown institute_code '${row.instituteCode}'`,
        });
        continue;
      }
      if (row.departmentCode && !dept) {
        errors.push({
          rowNumber,
          email,
          reason: `Unknown department_code '${row.departmentCode}'`,
        });
        continue;
      }
      if (row.officeCode && !office) {
        errors.push({
          rowNumber,
          email,
          reason: `Unknown office_code '${row.officeCode}'`,
        });
        continue;
      }

      const effectiveInstituteId =
        inst?.id ??
        (dept?.type === DepartmentType.INSTITUTE
          ? dept.id
          : dept?.parentId ?? null);
      const effectivePassword =
        row.password?.trim() || generateStrongTemporaryPassword(12);
      const passwordHash = await bcrypt.hash(effectivePassword, 10);
      const now = new Date();
      const accessScope = getDefaultAccessScopeForRole(role.code);

      const saved = await this.userRepository.save(
        this.userRepository.create({
          universityId: scope.universityId,
          roleId: role.id,
          instituteId: effectiveInstituteId,
          departmentId: dept?.id ?? null,
          officeId: office?.id ?? null,
          accessScope,
          permissions: normalizeUserPermissions(undefined, role.code),
          assignmentEffectiveFrom: now,
          canViewPriorHistory: false,
          canRouteDirectRegistrar: false,
          employeeCode: empCode,
          fullName,
          email,
          passwordHash,
          designation: row.designation?.trim() || null,
          phone: row.phone?.trim() || null,
          mobileNumber: row.phone?.trim() || null,
          isActive: true,
          isSuperAdmin: false,
        }),
      );

      await this.assignmentHistoryRepository.save(
        this.assignmentHistoryRepository.create({
          universityId: scope.universityId,
          userId: saved.id,
          changedBy: actor.impersonatedBy ? null : actor.userId,
          oldRoleId: null,
          newRoleId: saved.roleId,
          oldRoleCode: null,
          newRoleCode: role.code,
          oldAccessScope: null,
          newAccessScope: saved.accessScope,
          oldInstituteId: null,
          newInstituteId: saved.instituteId,
          oldDepartmentId: null,
          newDepartmentId: saved.departmentId,
          oldOfficeId: null,
          newOfficeId: saved.officeId,
          oldPermissions: null,
          newPermissions: saved.permissions,
          effectiveFrom: now,
          reason: 'Bulk CSV/User Creation',
        }),
      );

      await this.auditService.log({
        universityId: scope.universityId,
        userId: actor.userId,
        action: AuditAction.CREATE,
        tableName: TABLE_NAMES.USERS,
        recordId: saved.id,
        newValues: {
          event: 'PASSWORD_CREATED',
          actionType: 'USER_CREATED',
          targetUserId: saved.id,
          targetUserName: saved.fullName,
          targetUserEmail: saved.email,
          targetRoleCode: role.code,
          changedByUserId: actor.userId,
          changedByName: actor.fullName,
          changedByRole: actor.role,
          bulkImport: true,
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
      });

      existingEmails.add(email);
      if (empCode) existingEmpCodes.add(empCode.toUpperCase());

      const deptLabel =
        [
          inst?.name ?? inst?.code,
          dept?.name ?? dept?.code,
          office?.name ?? office?.code,
        ]
          .filter(Boolean)
          .join(' / ') || 'University-wide';

      createdCredentials.push({
        university: uniLabel,
        name: saved.fullName,
        email: saved.email,
        role: role.name,
        department: deptLabel,
        portalUrl,
        temporaryPassword: effectivePassword,
      });
    }

    if (createdCredentials.length > 0) {
      await this.auditService.log({
        universityId: scope.universityId,
        userId: actor.userId,
        action: AuditAction.CREATE,
        tableName: TABLE_NAMES.USERS,
        recordId: actor.userId,
        newValues: {
          event: 'BULK_PASSWORD_CREATED',
          actionType: 'BULK_USER_CREATED',
          createdCount: createdCredentials.length,
          skippedCount: skipped.length,
          errorCount: errors.length,
          changedByUserId: actor.userId,
          changedByName: actor.fullName,
          changedByRole: actor.role,
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
      });
    }

    return {
      totalRows: rawRows.length,
      createdCount: createdCredentials.length,
      skippedCount: skipped.length,
      errorCount: errors.length,
      createdCredentials,
      skipped,
      errors,
    };
  }

  async updateUser(
    id: number,
    dto: UpdateAdminUserDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<AdminSafeUser> {
    let notifyAssignmentChanges: string[] = [];

    let resetPasswordPlaintext: string | null = null;
    if (dto.autoGeneratePassword) {
      resetPasswordPlaintext = generateStrongTemporaryPassword(12);
    } else if (dto.password?.trim()) {
      resetPasswordPlaintext = dto.password.trim();
    }

    await this.dataSource.transaction(async (manager) => {
      const userRepo = manager.getRepository(User);
      const user = await userRepo.findOne({
        where: { id, universityId: scope.universityId },
        relations: { role: true, institute: true, department: true, office: true },
      });
      if (
        !user ||
        user.isSuperAdmin ||
        user.role?.code === RoleCode.SUPER_ADMIN ||
        (user.employeeCode ?? '').toUpperCase().startsWith('JMG-SADM-')
      ) {
        throw new NotFoundException(`User #${id} not found`);
      }

      if (user.id === actor.userId && dto.isActive === false) {
        throw new BadRequestException(
          'You cannot deactivate your own active administrator account',
        );
      }

      const nextRole =
        dto.roleId !== undefined && dto.roleId !== user.roleId
          ? await this.resolveRoleInTenant(dto.roleId, scope.universityId)
          : user.role;

      if (dto.roleId !== undefined && dto.roleId !== user.roleId && nextRole?.code === RoleCode.SUPER_ADMIN) {
        throw new BadRequestException(
          'Platform SUPER_ADMIN role cannot be assigned through university user management',
        );
      }

      if (
        user.id === actor.userId &&
        nextRole &&
        nextRole.code !== RoleCode.ADMIN &&
        nextRole.code !== RoleCode.SUPER_ADMIN
      ) {
        throw new BadRequestException(
          'You cannot remove your own ADMIN role while signed in',
        );
      }

      const nextEmail =
        dto.email !== undefined ? dto.email.trim().toLowerCase() : user.email;
      if (nextEmail !== user.email) {
        const duplicateEmail = await userRepo.findOne({
          where: {
            universityId: scope.universityId,
            email: nextEmail,
            id: Not(user.id),
          },
        });
        if (duplicateEmail) {
          throw new ConflictException(
            `A user with email '${nextEmail}' already exists`,
          );
        }
      }

      const nextEmployeeCode =
        dto.employeeCode !== undefined
          ? dto.employeeCode?.trim() || null
          : user.employeeCode;
      if (nextEmployeeCode && nextEmployeeCode !== user.employeeCode) {
        const duplicateCode = await userRepo.findOne({
          where: {
            universityId: scope.universityId,
            employeeCode: nextEmployeeCode,
            id: Not(user.id),
          },
        });
        if (duplicateCode) {
          throw new ConflictException(
            `Employee code '${nextEmployeeCode}' is already assigned`,
          );
        }
      }

      const incomingDepartmentId =
        dto.departmentId !== undefined ? dto.departmentId : dto.department_id;
      const incomingInstituteId =
        dto.instituteId !== undefined ? dto.instituteId : dto.institute_id;
      const incomingOfficeId =
        dto.officeId !== undefined ? dto.officeId : dto.office_id;

      const nextDepartmentId =
        incomingDepartmentId !== undefined
          ? incomingDepartmentId
          : user.departmentId;
      let nextInstituteId =
        incomingInstituteId !== undefined ? incomingInstituteId : user.instituteId;
      let nextOfficeId =
        incomingOfficeId !== undefined ? incomingOfficeId : user.officeId;

      const roleChanged = nextRole.id !== user.roleId;
      const nextAccessScope =
        dto.accessScope ??
        (roleChanged
          ? getDefaultAccessScopeForRole(nextRole.code)
          : user.accessScope ?? getDefaultAccessScopeForRole(nextRole.code));

      if (
        nextAccessScope === AccessScope.INSTITUTE &&
        !nextInstituteId &&
        incomingInstituteId === undefined &&
        user.department
      ) {
        nextInstituteId =
          user.department.type === DepartmentType.INSTITUTE
            ? user.department.id
            : user.department.parentId ?? null;
      }

      if (
        nextAccessScope === AccessScope.OFFICE_BRANCH &&
        !nextOfficeId &&
        incomingOfficeId === undefined &&
        user.department &&
        (user.department.type === DepartmentType.OFFICE ||
          user.department.type === DepartmentType.BRANCH)
      ) {
        nextOfficeId = user.department.id;
      }

      const nextPermissions =
        dto.permissions !== undefined
          ? normalizeUserPermissions(dto.permissions, nextRole.code)
          : roleChanged
            ? normalizeUserPermissions(undefined, nextRole.code)
            : normalizeUserPermissions(user.permissions, nextRole.code);

      const { institute: nextInstitute, department: nextDepartment, office: nextOffice } =
        await this.resolveScopeAndUnits({
          role: nextRole,
          universityId: scope.universityId,
          accessScope: nextAccessScope,
          instituteId: nextInstituteId,
          departmentId: nextDepartmentId,
          officeId: nextOfficeId,
        });

      const previousEffectiveScope =
        user.accessScope ?? getDefaultAccessScopeForRole(user.role.code);
      const unitOrScopeChanged =
        (nextInstitute?.id ?? null) !== user.instituteId ||
        (nextDepartment?.id ?? null) !== user.departmentId ||
        (nextOffice?.id ?? null) !== user.officeId ||
        nextAccessScope !== previousEffectiveScope;
      const assignmentChanged = roleChanged || unitOrScopeChanged;

      const now = new Date();
      const shouldResetEffective =
        dto.resetEffectiveFrom === true ||
        (dto.resetEffectiveFrom !== false && unitOrScopeChanged);
      const nextEffectiveFrom = shouldResetEffective
        ? now
        : user.assignmentEffectiveFrom ?? user.createdAt ?? now;

      const oldValues: Record<string, unknown> = {
        fullName: user.fullName,
        email: user.email,
        employeeCode: user.employeeCode,
        roleId: user.roleId,
        roleCode: user.role?.code ?? null,
        instituteId: user.instituteId,
        instituteCode: user.institute?.code ?? null,
        departmentId: user.departmentId,
        departmentCode: user.department?.code ?? null,
        officeId: user.officeId,
        officeCode: user.office?.code ?? null,
        accessScope: previousEffectiveScope,
        permissions: user.permissions,
        assignmentEffectiveFrom: user.assignmentEffectiveFrom,
        canViewPriorHistory: Boolean(user.canViewPriorHistory),
        canRouteDirectRegistrar: Boolean(user.canRouteDirectRegistrar),
        designation: user.designation,
        mobileNumber: user.mobileNumber ?? user.phone ?? null,
        enrollmentNo: user.enrollmentNo,
        program: user.program,
        gender: user.gender,
        bloodGroup: user.bloodGroup,
        photoUrl: user.photoUrl,
        isActive: user.isActive,
      };

      const oldRoleId = user.roleId;
      const oldRoleCode = user.role?.code ?? null;
      const oldInstituteId = user.instituteId;
      const oldDepartmentId = user.departmentId;
      const oldOfficeId = user.officeId;
      const oldPermissions = user.permissions;

      user.email = nextEmail;
      user.employeeCode = nextEmployeeCode;
      if (dto.fullName !== undefined) user.fullName = dto.fullName.trim();
      user.roleId = nextRole.id;
      user.role = nextRole;
      user.instituteId = nextInstitute?.id ?? null;
      user.institute = nextInstitute;
      user.departmentId = nextDepartment?.id ?? null;
      user.department = nextDepartment;
      user.officeId = nextOffice?.id ?? null;
      user.office = nextOffice;
      user.accessScope = nextAccessScope;
      user.permissions = nextPermissions;
      user.assignmentEffectiveFrom = nextEffectiveFrom;

      if (dto.designation !== undefined) {
        user.designation = dto.designation?.trim() || null;
      }
      if (dto.phone !== undefined) {
        user.phone = dto.phone?.trim() || null;
      }
      if (dto.mobileNumber !== undefined) {
        user.mobileNumber = dto.mobileNumber?.trim() || null;
      }
      if (dto.photoUrl !== undefined) {
        user.photoUrl = dto.photoUrl?.trim() || null;
      }
      if (dto.enrollmentNo !== undefined) {
        user.enrollmentNo = dto.enrollmentNo?.trim() || null;
      }
      if (dto.program !== undefined) {
        user.program = dto.program?.trim() || null;
      }
      if (dto.gender !== undefined) {
        user.gender = dto.gender?.trim() || null;
      }
      if (dto.bloodGroup !== undefined) {
        user.bloodGroup = dto.bloodGroup?.trim() || null;
      }
      if (dto.isActive !== undefined) {
        user.isActive = dto.isActive;
      }
      if (dto.canViewPriorHistory !== undefined) {
        user.canViewPriorHistory = dto.canViewPriorHistory;
      }
      if (dto.canRouteDirectRegistrar !== undefined) {
        user.canRouteDirectRegistrar = dto.canRouteDirectRegistrar;
      }
      if (resetPasswordPlaintext) {
        user.passwordHash = await bcrypt.hash(resetPasswordPlaintext, 10);
      }

      await userRepo.save(user);

      if (assignmentChanged || shouldResetEffective) {
        await manager.getRepository(UserAssignmentHistory).save(
          manager.getRepository(UserAssignmentHistory).create({
            universityId: scope.universityId,
            userId: user.id,
            changedBy: actor.impersonatedBy ? null : actor.userId,
            oldRoleId,
            newRoleId: user.roleId,
            oldRoleCode,
            newRoleCode: nextRole?.code ?? null,
            oldAccessScope: previousEffectiveScope,
            newAccessScope: user.accessScope,
            oldInstituteId,
            newInstituteId: user.instituteId,
            oldDepartmentId,
            newDepartmentId: user.departmentId,
            oldOfficeId,
            newOfficeId: user.officeId,
            oldPermissions,
            newPermissions: user.permissions,
            effectiveFrom: nextEffectiveFrom,
            reason:
              dto.assignmentReason?.trim() ||
              (shouldResetEffective
                ? 'Unit / scope reassignment'
                : 'Role / access update'),
          }),
        );
      }

      const priorHistoryChanged =
        dto.canViewPriorHistory !== undefined &&
        Boolean(dto.canViewPriorHistory) !== Boolean(oldValues.canViewPriorHistory);
      const directRegistrarChanged =
        dto.canRouteDirectRegistrar !== undefined &&
        Boolean(dto.canRouteDirectRegistrar) !==
          Boolean(oldValues.canRouteDirectRegistrar);
      const permissionsChanged =
        JSON.stringify(oldPermissions ?? {}) !==
        JSON.stringify(user.permissions ?? {});

      if (roleChanged) {
        notifyAssignmentChanges.push(`Role updated to ${nextRole.name}`);
      }
      if (unitOrScopeChanged) {
        const unitParts = [
          nextInstitute ? nextInstitute.code : null,
          nextDepartment ? nextDepartment.code : null,
          nextOffice ? nextOffice.code : null,
        ].filter(Boolean);
        notifyAssignmentChanges.push(
          `Assignment updated (${nextAccessScope}${unitParts.length > 0 ? `: ${unitParts.join(' / ')}` : ''})`,
        );
      }
      if (priorHistoryChanged) {
        notifyAssignmentChanges.push(
          user.canViewPriorHistory
            ? 'Prior Assignment History (Read-Only) enabled'
            : 'Prior Assignment History (Read-Only) disabled',
        );
      }
      if (directRegistrarChanged) {
        notifyAssignmentChanges.push(
          user.canRouteDirectRegistrar
            ? 'Direct-to-Registrar routing permission enabled'
            : 'Direct-to-Registrar routing permission disabled',
        );
      }
      if (!assignmentChanged && permissionsChanged) {
        notifyAssignmentChanges.push('Module permissions updated');
      }

      await this.auditService.log(
        {
          universityId: scope.universityId,
          userId: actor.userId,
          action: AuditAction.UPDATE,
          tableName: TABLE_NAMES.USERS,
          recordId: user.id,
          oldValues,
          newValues: {
            fullName: user.fullName,
            email: user.email,
            employeeCode: user.employeeCode,
            roleId: user.roleId,
            roleCode: nextRole?.code ?? null,
            instituteId: user.instituteId,
            instituteCode: nextInstitute?.code ?? null,
            departmentId: user.departmentId,
            departmentCode: nextDepartment?.code ?? null,
            officeId: user.officeId,
            officeCode: nextOffice?.code ?? null,
            accessScope: user.accessScope,
            permissions: user.permissions,
            assignmentEffectiveFrom: user.assignmentEffectiveFrom,
            canViewPriorHistory: Boolean(user.canViewPriorHistory),
            canRouteDirectRegistrar: Boolean(user.canRouteDirectRegistrar),
            designation: user.designation,
            mobileNumber: user.mobileNumber,
            enrollmentNo: user.enrollmentNo,
            program: user.program,
            gender: user.gender,
            bloodGroup: user.bloodGroup,
            photoUrl: user.photoUrl,
            isActive: user.isActive,
            passwordReset: Boolean(resetPasswordPlaintext),
            ...(resetPasswordPlaintext
              ? {
                  event: 'ADMIN_PASSWORD_RESET',
                  actionType: 'ADMIN_RESET',
                  targetUserId: user.id,
                  targetUserName: user.fullName,
                  targetUserEmail: user.email,
                  targetRoleCode: nextRole?.code ?? null,
                  changedByUserId: actor.userId,
                  changedByName: actor.fullName,
                  changedByRole: actor.role,
                }
              : {}),
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );
    });

    const updated = await this.userRepository.findOne({
      where: { id, universityId: scope.universityId },
      relations: {
        university: true,
        role: true,
        institute: true,
        department: true,
        office: true,
      },
    });
    if (!updated) {
      throw new NotFoundException(`User #${id} not found`);
    }

    if (notifyAssignmentChanges.length > 0) {
      await this.notificationsService.notifyUsers({
        universityId: scope.universityId,
        userIds: [updated.id],
        excludeUserId: actor.userId,
        type: 'ASSIGNMENT_UPDATED',
        title: 'Assignment / Access Updated by Admin',
        message: notifyAssignmentChanges.join(' · '),
        targetUrl: '/profile',
      });
    }

    const safeUpdated = this.toSafeUser(updated);
    if (resetPasswordPlaintext) {
      const deptLabel =
        [
          updated.institute?.name ?? updated.institute?.code,
          updated.department?.name ?? updated.department?.code,
          updated.office?.name ?? updated.office?.code,
        ]
          .filter(Boolean)
          .join(' / ') || 'University-wide';
      return {
        ...safeUpdated,
        credential: {
          university: updated.university
            ? `${updated.university.name} (${updated.university.code})`
            : actor.universityName || 'University',
          name: updated.fullName,
          email: updated.email,
          role: updated.role?.name ?? updated.role?.code ?? 'User',
          department: deptLabel,
          portalUrl: buildTenantPortalLoginUrl(
            updated.university?.slug || 'ssiu',
          ),
          temporaryPassword: resetPasswordPlaintext,
        },
      };
    }

    return safeUpdated;
  }

  async listUserAssignmentHistory(
    userId: number,
    scope: TenantScope,
  ): Promise<UserAssignmentHistory[]> {
    const exists = await this.userRepository.findOne({
      where: { id: userId, universityId: scope.universityId },
      select: ['id'],
    });
    if (!exists) {
      throw new NotFoundException(`User #${userId} not found`);
    }

    const rows = await this.assignmentHistoryRepository.find({
      where: { universityId: scope.universityId, userId },
      relations: { changedByUser: { role: true } },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: 25,
    });

    return rows.map((row) => {
      const changedBySuperAdmin =
        Boolean(row.changedByUser?.isSuperAdmin) ||
        row.changedByUser?.role?.code === RoleCode.SUPER_ADMIN;
      if (!changedBySuperAdmin) {
        return row;
      }
      return {
        ...row,
        changedBy: null,
        changedByUser: null,
        reason: row.reason?.includes('Super Admin')
          ? 'System assignment update'
          : row.reason,
      };
    });
  }

  async listRoles(scope: TenantScope): Promise<Role[]> {
    const roles = await this.roleRepository.find({
      where: [
        { universityId: scope.universityId },
        { universityId: IsNull() },
      ],
      order: { hierarchyLevel: 'ASC', id: 'ASC' },
    });
    return roles.filter((r) => r.code !== RoleCode.SUPER_ADMIN);
  }

  async listDepartments(
    scope: TenantScope,
    query?: ListAdminDepartmentsQueryDto,
  ): Promise<Department[]> {
    const qb = this.departmentRepository
      .createQueryBuilder('dept')
      .leftJoinAndSelect('dept.parent', 'parent')
      .where('dept.universityId = :universityId', {
        universityId: scope.universityId,
      });

    if (query?.type) {
      qb.andWhere('dept.type = :type', { type: query.type });
    }
    if (query?.isActive !== undefined) {
      qb.andWhere('dept.isActive = :isActive', { isActive: query.isActive });
    }
    if (query?.search?.trim()) {
      const search = `%${escapeLikePattern(query.search.trim())}%`;
      qb.andWhere(
        "(dept.code LIKE :search ESCAPE '\\\\' OR dept.name LIKE :search ESCAPE '\\\\')",
        { search },
      );
    }

    return qb.orderBy('dept.type', 'ASC').addOrderBy('dept.name', 'ASC').getMany();
  }

  async createDepartment(
    dto: CreateAdminDepartmentDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<Department> {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.departmentRepository.findOne({
      where: { universityId: scope.universityId, code },
    });
    if (existing) {
      throw new ConflictException(
        `Organizational unit with code '${code}' already exists`,
      );
    }

    if (dto.parentId) {
      await this.resolveDepartmentInTenant(dto.parentId, scope.universityId);
    }

    return this.dataSource.transaction(async (manager) => {
      const deptRepo = manager.getRepository(Department);
      const saved = await deptRepo.save(
        deptRepo.create({
          universityId: scope.universityId,
          code,
          name: dto.name.trim(),
          type: dto.type ?? DepartmentType.DEPARTMENT,
          parentId: dto.parentId ?? null,
          isActive: dto.isActive ?? true,
          allowDirectRegistrar: dto.allowDirectRegistrar ?? false,
        }),
      );

      await this.auditService.log(
        {
          universityId: scope.universityId,
          userId: actor.userId,
          action: AuditAction.CREATE,
          tableName: TABLE_NAMES.DEPARTMENTS,
          recordId: saved.id,
          newValues: {
            code: saved.code,
            name: saved.name,
            type: saved.type,
            parentId: saved.parentId,
            isActive: saved.isActive,
            allowDirectRegistrar: saved.allowDirectRegistrar,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      const loaded = await deptRepo.findOne({
        where: { id: saved.id },
        relations: { parent: true },
      });
      return loaded ?? saved;
    });
  }

  async updateDepartment(
    id: number,
    dto: UpdateAdminDepartmentDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<Department> {
    return this.dataSource.transaction(async (manager) => {
      const deptRepo = manager.getRepository(Department);
      const dept = await deptRepo.findOne({
        where: { id, universityId: scope.universityId },
      });
      if (!dept) {
        throw new NotFoundException(`Organizational unit #${id} not found`);
      }

      const nextCode =
        dto.code !== undefined ? dto.code.trim().toUpperCase() : dept.code;
      if (nextCode !== dept.code) {
        const duplicateCode = await deptRepo.findOne({
          where: {
            universityId: scope.universityId,
            code: nextCode,
            id: Not(dept.id),
          },
        });
        if (duplicateCode) {
          throw new ConflictException(
            `Organizational unit with code '${nextCode}' already exists`,
          );
        }
      }

      if (dto.parentId) {
        if (dto.parentId === dept.id) {
          throw new BadRequestException(
            'Organizational unit cannot be its own parent',
          );
        }
        await this.resolveDepartmentInTenant(dto.parentId, scope.universityId);
      }

      const oldValues = {
        code: dept.code,
        name: dept.name,
        type: dept.type,
        parentId: dept.parentId,
        isActive: dept.isActive,
        allowDirectRegistrar: Boolean(dept.allowDirectRegistrar),
      };

      dept.code = nextCode;
      if (dto.name !== undefined) dept.name = dto.name.trim();
      if (dto.type !== undefined) dept.type = dto.type;
      if (dto.parentId !== undefined) dept.parentId = dto.parentId;
      if (dto.isActive !== undefined) dept.isActive = dto.isActive;
      if (dto.allowDirectRegistrar !== undefined) {
        dept.allowDirectRegistrar = dto.allowDirectRegistrar;
      }

      const saved = await deptRepo.save(dept);

      await this.auditService.log(
        {
          universityId: scope.universityId,
          userId: actor.userId,
          action: AuditAction.UPDATE,
          tableName: TABLE_NAMES.DEPARTMENTS,
          recordId: saved.id,
          oldValues,
          newValues: {
            code: saved.code,
            name: saved.name,
            type: saved.type,
            parentId: saved.parentId,
            isActive: saved.isActive,
            allowDirectRegistrar: Boolean(saved.allowDirectRegistrar),
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      const loaded = await deptRepo.findOne({
        where: { id: saved.id },
        relations: { parent: true },
      });
      return loaded ?? saved;
    });
  }

  private excludePlatformInternalAuditLogs(
    qb: SelectQueryBuilder<AuditLog>,
    alias = 'audit',
    actorRoleAlias?: string,
  ): SelectQueryBuilder<AuditLog> {
    if (actorRoleAlias) {
      qb.andWhere(
        `(${actorRoleAlias}.code IS NULL OR ${actorRoleAlias}.code != :excludedSuperAdminRole)`,
        { excludedSuperAdminRole: RoleCode.SUPER_ADMIN },
      );
    }
    return qb.andWhere(
      `(${alias}.new_values IS NULL OR (
        COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${alias}.new_values, '$.event')), '') NOT IN ('SUPER_ADMIN_IMPERSONATION', 'SUPER_ADMIN_PASSWORD_RESET')
        AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${alias}.new_values, '$.actionType')), '') NOT IN ('IMPERSONATION', 'SUPER_ADMIN_RESET', 'POLICY_CHANGE', 'TENANT_STATUS_CHANGE')
        AND JSON_EXTRACT(${alias}.new_values, '$.impersonatedBy') IS NULL
        AND COALESCE(JSON_EXTRACT(${alias}.new_values, '$.impersonatedSession'), FALSE) != TRUE
        AND COALESCE(JSON_EXTRACT(${alias}.new_values, '$.superAdminAction'), FALSE) != TRUE
        AND COALESCE(JSON_EXTRACT(${alias}.new_values, '$.platformInternal'), FALSE) != TRUE
      ))`,
    );
  }

  async listAuditLogs(
    query: ListAdminAuditLogsQueryDto,
    scope: TenantScope,
  ): Promise<PaginatedAdminResult<Record<string, unknown>>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;

    const qb = this.auditLogRepository
      .createQueryBuilder('audit')
      .leftJoin('audit.actorUser', 'actor')
      .leftJoin('actor.role', 'actorRole')
      .addSelect([
        'actor.id',
        'actor.fullName',
        'actor.email',
        'actorRole.code',
        'actorRole.name',
      ])
      .where('audit.universityId = :universityId', {
        universityId: scope.universityId,
      });

    this.excludePlatformInternalAuditLogs(qb, 'audit', 'actorRole');

    if (query.userId) {
      qb.andWhere('audit.actorUserId = :userId', { userId: query.userId });
    }
    if (query.action) {
      qb.andWhere('audit.action = :action', { action: query.action });
    }
    if (query.entityName?.trim()) {
      qb.andWhere('audit.entityName = :entityName', {
        entityName: query.entityName.trim(),
      });
    }
    if (query.search?.trim()) {
      const search = `%${escapeLikePattern(query.search.trim())}%`;
      qb.andWhere(
        "(audit.entityName LIKE :search ESCAPE '\\\\' OR audit.entityId LIKE :search ESCAPE '\\\\' OR actor.fullName LIKE :search ESCAPE '\\\\' OR actor.email LIKE :search ESCAPE '\\\\')",
        { search },
      );
    }

    qb.orderBy('audit.createdAt', 'DESC')
      .addOrderBy('audit.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    return {
      data: rows.map((row) => ({
        id: row.id,
        universityId: row.universityId,
        actorUserId: row.actorUserId,
        action: row.action,
        entityName: row.entityName,
        entityId: row.entityId,
        oldValues: row.oldValues,
        newValues: row.newValues,
        ipAddress: row.ipAddress,
        createdAt: row.createdAt,
        actorUser: row.actorUser
          ? {
              id: row.actorUser.id,
              fullName: row.actorUser.fullName,
              email: row.actorUser.email,
              roleCode: row.actorUser.role?.code ?? null,
            }
          : null,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async listNotesheetHistory(
    query: ListAdminNotesheetHistoryQueryDto,
    scope: TenantScope,
  ): Promise<PaginatedAdminResult<Record<string, unknown>>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;

    const qb = this.historyRepository
      .createQueryBuilder('history')
      .leftJoin('history.notesheet', 'notesheet')
      .leftJoin('history.actedByUser', 'actor')
      .leftJoin('actor.role', 'actorRole')
      .addSelect([
        'notesheet.id',
        'notesheet.outwardNumber',
        'notesheet.inwardNumber',
        'notesheet.subject',
        'notesheet.status',
        'actor.id',
        'actor.fullName',
        'actor.email',
        'actorRole.code',
      ])
      .where('history.universityId = :universityId', {
        universityId: scope.universityId,
      })
      .andWhere(
        '(actorRole.code IS NULL OR actorRole.code != :excludedSuperAdminRole)',
        { excludedSuperAdminRole: RoleCode.SUPER_ADMIN },
      );

    if (query.userId) {
      qb.andWhere('history.actedBy = :userId', { userId: query.userId });
    }
    if (query.action) {
      qb.andWhere('history.action = :action', { action: query.action });
    }
    if (query.outwardNumber?.trim()) {
      const outward = `%${escapeLikePattern(query.outwardNumber.trim())}%`;
      qb.andWhere("notesheet.outwardNumber LIKE :outward ESCAPE '\\\\'", {
        outward,
      });
    }
    if (query.search?.trim()) {
      const search = `%${escapeLikePattern(query.search.trim())}%`;
      qb.andWhere(
        "(notesheet.outwardNumber LIKE :search ESCAPE '\\\\' OR notesheet.subject LIKE :search ESCAPE '\\\\' OR actor.fullName LIKE :search ESCAPE '\\\\' OR actor.email LIKE :search ESCAPE '\\\\' OR history.remarks LIKE :search ESCAPE '\\\\')",
        { search },
      );
    }

    qb.orderBy('history.actedAt', 'DESC')
      .addOrderBy('history.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    return {
      data: rows.map((row) => ({
        id: row.id,
        notesheetId: row.notesheetId,
        action: row.action,
        fromRole: row.fromRole,
        toRole: row.toRole,
        version: row.version,
        remarks: row.remarks,
        changeSummary: row.changeSummary,
        signatureReference: row.signatureReference,
        actedBy: row.actedBy,
        actedAt: row.actedAt,
        notesheet: row.notesheet
          ? {
              id: row.notesheet.id,
              outwardNumber: row.notesheet.outwardNumber,
              inwardNumber: row.notesheet.inwardNumber,
              subject: row.notesheet.subject,
              status: row.notesheet.status,
            }
          : null,
        actedByUser: row.actedByUser
          ? {
              id: row.actedByUser.id,
              fullName: row.actedByUser.fullName,
              email: row.actedByUser.email,
              roleCode: row.actedByUser.role?.code ?? null,
            }
          : null,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getSystemInfo(scope: TenantScope): Promise<Record<string, unknown>> {
    const [
      university,
      userRoleCounts,
      totalDepartments,
      totalNotesheets,
      totalAuditLogs,
      totalHistoryEvents,
    ] = await Promise.all([
      this.universityRepository.findOne({ where: { id: scope.universityId } }),
      this.userRepository
        .createQueryBuilder('u')
        .innerJoin('u.role', 'role')
        .select('UPPER(role.code)', 'roleCode')
        .addSelect('COUNT(u.id)', 'totalCount')
        .addSelect(
          'SUM(CASE WHEN u.isActive = 1 THEN 1 ELSE 0 END)',
          'activeCount',
        )
        .where('u.universityId = :universityId', {
          universityId: scope.universityId,
        })
        .andWhere('u.isSuperAdmin = :isSuperAdmin', { isSuperAdmin: false })
        .andWhere('UPPER(role.code) != :excludedSuperAdminRole', {
          excludedSuperAdminRole: RoleCode.SUPER_ADMIN,
        })
        .andWhere(
          "UPPER(COALESCE(u.employee_code, '')) NOT LIKE 'JMG-SADM-%'",
        )
        .groupBy('UPPER(role.code)')
        .getRawMany<{
          roleCode: string | null;
          totalCount: string;
          activeCount: string;
        }>(),
      this.departmentRepository.count({
        where: { universityId: scope.universityId },
      }),
      this.notesheetRepository.count({
        where: { universityId: scope.universityId },
      }),
      this.excludePlatformInternalAuditLogs(
        this.auditLogRepository
          .createQueryBuilder('audit')
          .leftJoin('audit.actorUser', 'actor')
          .leftJoin('actor.role', 'actorRole')
          .where('audit.universityId = :universityId', {
            universityId: scope.universityId,
          }),
        'audit',
        'actorRole',
      ).getCount(),
      this.historyRepository.count({
        where: { universityId: scope.universityId },
      }),
    ]);

    let totalUsers = 0;
    let activeUsers = 0;
    let studentsTotal = 0;
    let studentsActive = 0;

    for (const row of userRoleCounts) {
      const code = (row.roleCode ?? '').trim().toUpperCase();
      if (code === RoleCode.SUPER_ADMIN) {
        continue;
      }
      const total = Number(row.totalCount ?? 0) || 0;
      const active = Number(row.activeCount ?? 0) || 0;

      if (code === RoleCode.STUDENT) {
        studentsTotal += total;
        studentsActive += active;
      } else {
        totalUsers += total;
        activeUsers += active;
      }
    }

    return {
      university: university
        ? {
            id: university.id,
            code: university.code,
            name: university.name,
            shortName: university.shortName,
            domain: university.domain,
            address: university.address,
            planName: university.planName,
            maxUsers: university.maxUsers,
            paymentStatus: university.paymentStatus,
            subscriptionEndDate: university.subscriptionEndDate,
            isActive: university.isActive,
          }
        : null,
      counts: {
        totalUsers,
        activeUsers,
        staffTotal: totalUsers,
        staffActive: activeUsers,
        studentsTotal,
        studentsActive,
        totalStudents: studentsTotal,
        activeStudents: studentsActive,
        totalDepartments,
        totalNotesheets,
        totalAuditLogs,
        totalHistoryEvents,
      },
      configuration: {
        workflowOrder: NOTESHEET_WORKFLOW_ORDER,
        databaseSslEnabled: process.env.DB_SSL === 'true',
        corsOrigin:
          process.env.CORS_ORIGIN ??
          process.env.APP_PUBLIC_URL ??
          'http://localhost:5173',
        jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '8h',
        maxAttachmentSizeMb: 25,
      },
    };
  }

  private parseDateBound(raw?: string, isEnd = false): Date | null {
    const trimmed = raw?.trim();
    if (!trimmed) return null;
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
    const parsed = isDateOnly
      ? new Date(`${trimmed}T${isEnd ? '23:59:59.999' : '00:00:00.000'}Z`)
      : new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException(`Invalid date filter '${trimmed}'`);
    }
    return parsed;
  }

  private formatAuditDetails(row: AuditLog): string {
    if (row.action === AuditAction.LOGIN) {
      const parts: string[] = [];
      if (row.ipAddress) parts.push(`IP: ${row.ipAddress}`);
      if (row.userAgent) parts.push(`Client: ${row.userAgent.slice(0, 60)}`);
      return parts.length > 0 ? parts.join(' · ') : 'Signed in to ERP';
    }

    const oldVals = row.oldValues ?? {};
    const newVals = row.newValues ?? {};
    const keys = Array.from(
      new Set([...Object.keys(oldVals), ...Object.keys(newVals)]),
    );
    if (keys.length === 0) return '—';

    const stringify = (val: unknown): string => {
      if (val === null || val === undefined || val === '') return '—';
      if (typeof val === 'boolean') return val ? 'true' : 'false';
      if (typeof val === 'object') return JSON.stringify(val);
      return String(val);
    };

    if (row.oldValues && row.newValues) {
      const diffs = keys
        .filter(
          (k) => JSON.stringify(oldVals[k]) !== JSON.stringify(newVals[k]),
        )
        .map((k) => `${k}: ${stringify(oldVals[k])} -> ${stringify(newVals[k])}`);
      if (diffs.length > 0) return diffs.slice(0, 5).join(' | ');
    }

    return keys
      .slice(0, 5)
      .map((k) => `${k}: ${stringify(newVals[k] ?? oldVals[k])}`)
      .join(' | ');
  }

  async getActivityReport(
    query: GetAdminActivityReportQueryDto,
    scope: TenantScope,
  ): Promise<AdminActivityReportResult> {
    const fromBound = this.parseDateBound(query.fromDate, false);
    const toBound = this.parseDateBound(query.toDate, true);
    if (fromBound && toBound && fromBound.getTime() > toBound.getTime()) {
      throw new BadRequestException(
        'fromDate must be earlier than or equal to toDate',
      );
    }

    const actionType = query.actionType ?? 'ALL';
    const feedLimit = query.limit ?? 200;
    const normalizedSearch = query.search?.trim().toLowerCase() || '';
    const feedQueryCap = normalizedSearch
      ? 1000
      : Math.min(Math.max(feedLimit * 2, 100), 500);

    const userQb = this.userRepository
      .createQueryBuilder('user')
      .leftJoin('user.role', 'role')
      .leftJoin('user.department', 'department')
      .select([
        'user.id',
        'user.fullName',
        'user.email',
        'user.employeeCode',
        'user.isActive',
        'user.lastLoginAt',
        'role.code',
        'role.name',
        'department.code',
        'department.name',
      ])
      .where('user.universityId = :universityId', {
        universityId: scope.universityId,
      })
      .andWhere('user.isSuperAdmin = :isSuperAdmin', { isSuperAdmin: false })
      .andWhere('(role.code IS NULL OR role.code != :excludedSuperAdminRole)', {
        excludedSuperAdminRole: RoleCode.SUPER_ADMIN,
      })
      .andWhere(
        "UPPER(COALESCE(user.employee_code, '')) NOT LIKE 'JMG-SADM-%'",
      );

    if (query.userId) {
      userQb.andWhere('user.id = :userId', { userId: query.userId });
    }
    if (query.roleCode) {
      userQb.andWhere('role.code = :roleCode', { roleCode: query.roleCode });
    }
    userQb.orderBy('user.id', 'ASC');

    const auditQb = this.auditLogRepository
      .createQueryBuilder('audit')
      .leftJoin('audit.actorUser', 'actor')
      .leftJoin('actor.role', 'actorRole')
      .select([
        'audit.id',
        'audit.actorUserId',
        'audit.entityName',
        'audit.entityId',
        'audit.action',
        'audit.oldValues',
        'audit.newValues',
        'audit.ipAddress',
        'audit.createdAt',
        'actor.id',
        'actor.fullName',
        'actor.email',
        'actorRole.code',
      ])
      .where('audit.universityId = :universityId', {
        universityId: scope.universityId,
      })
      .andWhere('audit.action != :workflowTransitionAction', {
        workflowTransitionAction: AuditAction.WORKFLOW_TRANSITION,
      });

    this.excludePlatformInternalAuditLogs(auditQb, 'audit', 'actorRole');

    if (fromBound) {
      auditQb.andWhere('audit.createdAt >= :fromBound', { fromBound });
    }
    if (toBound) {
      auditQb.andWhere('audit.createdAt <= :toBound', { toBound });
    }
    if (query.userId) {
      auditQb.andWhere('audit.actorUserId = :userId', { userId: query.userId });
    }
    if (query.roleCode) {
      auditQb.andWhere('actorRole.code = :roleCode', {
        roleCode: query.roleCode,
      });
    }
    auditQb
      .orderBy('audit.createdAt', 'DESC')
      .addOrderBy('audit.id', 'DESC')
      .take(feedQueryCap);

    const historyQb = this.historyRepository
      .createQueryBuilder('history')
      .leftJoin('history.notesheet', 'notesheet')
      .leftJoin('history.actedByUser', 'actor')
      .leftJoin('actor.role', 'actorRole')
      .select([
        'history.id',
        'history.notesheetId',
        'history.action',
        'history.fromRole',
        'history.toRole',
        'history.version',
        'history.remarks',
        'history.changeSummary',
        'history.actedBy',
        'history.actedAt',
        'notesheet.id',
        'notesheet.outwardNumber',
        'notesheet.subject',
        'actor.id',
        'actor.fullName',
        'actor.email',
        'actorRole.code',
      ])
      .where('history.universityId = :universityId', {
        universityId: scope.universityId,
      })
      .andWhere(
        '(actorRole.code IS NULL OR actorRole.code != :excludedSuperAdminRole)',
        { excludedSuperAdminRole: RoleCode.SUPER_ADMIN },
      );

    if (fromBound) {
      historyQb.andWhere('history.actedAt >= :fromBound', { fromBound });
    }
    if (toBound) {
      historyQb.andWhere('history.actedAt <= :toBound', { toBound });
    }
    if (query.userId) {
      historyQb.andWhere('history.actedBy = :userId', { userId: query.userId });
    }
    if (query.roleCode) {
      historyQb.andWhere('actorRole.code = :roleCode', {
        roleCode: query.roleCode,
      });
    }
    historyQb
      .orderBy('history.actedAt', 'DESC')
      .addOrderBy('history.id', 'DESC')
      .take(feedQueryCap);

    const auditAggQb = this.auditLogRepository
      .createQueryBuilder('audit')
      .leftJoin('audit.actorUser', 'actor')
      .leftJoin('actor.role', 'actorRole')
      .select('audit.actorUserId', 'actorUserId')
      .addSelect(
        'SUM(CASE WHEN audit.action = :loginAction THEN 1 ELSE 0 END)',
        'loginCount',
      )
      .addSelect(
        'MAX(CASE WHEN audit.action = :loginAction THEN audit.createdAt ELSE NULL END)',
        'lastLoginAt',
      )
      .addSelect(
        'SUM(CASE WHEN audit.action != :loginAction THEN 1 ELSE 0 END)',
        'changeCount',
      )
      .where('audit.universityId = :universityId', {
        universityId: scope.universityId,
      })
      .andWhere('audit.action != :workflowTransitionAction', {
        workflowTransitionAction: AuditAction.WORKFLOW_TRANSITION,
      })
      .setParameter('loginAction', AuditAction.LOGIN);

    this.excludePlatformInternalAuditLogs(auditAggQb, 'audit', 'actorRole');

    if (fromBound) {
      auditAggQb.andWhere('audit.createdAt >= :fromBound', { fromBound });
    }
    if (toBound) {
      auditAggQb.andWhere('audit.createdAt <= :toBound', { toBound });
    }
    if (query.userId) {
      auditAggQb.andWhere('audit.actorUserId = :userId', { userId: query.userId });
    }
    if (query.roleCode) {
      auditAggQb.andWhere('actorRole.code = :roleCode', {
        roleCode: query.roleCode,
      });
    }
    auditAggQb.groupBy('audit.actorUserId');

    const historyAggQb = this.historyRepository
      .createQueryBuilder('history')
      .leftJoin('history.actedByUser', 'actor')
      .leftJoin('actor.role', 'actorRole')
      .select('history.actedBy', 'actedBy')
      .addSelect('COUNT(history.id)', 'changeCount')
      .where('history.universityId = :universityId', {
        universityId: scope.universityId,
      })
      .andWhere(
        '(actorRole.code IS NULL OR actorRole.code != :excludedSuperAdminRole)',
        { excludedSuperAdminRole: RoleCode.SUPER_ADMIN },
      );

    if (fromBound) {
      historyAggQb.andWhere('history.actedAt >= :fromBound', { fromBound });
    }
    if (toBound) {
      historyAggQb.andWhere('history.actedAt <= :toBound', { toBound });
    }
    if (query.userId) {
      historyAggQb.andWhere('history.actedBy = :userId', { userId: query.userId });
    }
    if (query.roleCode) {
      historyAggQb.andWhere('actorRole.code = :roleCode', {
        roleCode: query.roleCode,
      });
    }
    historyAggQb.groupBy('history.actedBy');

    const [users, auditRows, historyRows, auditAggRows, historyAggRows] =
      await Promise.all([
        userQb.getMany(),
        auditQb.getMany(),
        historyQb.getMany(),
        auditAggQb.getRawMany<{
          actorUserId: number | null;
          loginCount: string;
          lastLoginAt: Date | string | null;
          changeCount: string;
        }>(),
        historyAggQb.getRawMany<{
          actedBy: number | null;
          changeCount: string;
        }>(),
      ]);

    const loginCountByUser = new Map<number, number>();
    const lastLoginInPeriodByUser = new Map<number, Date>();
    const changeCountByUser = new Map<number, number>();

    for (const agg of auditAggRows) {
      const uid = Number(agg.actorUserId);
      if (!uid) continue;
      const logins = Number(agg.loginCount ?? 0) || 0;
      const changes = Number(agg.changeCount ?? 0) || 0;
      if (logins > 0) {
        loginCountByUser.set(uid, logins);
      }
      if (changes > 0) {
        changeCountByUser.set(uid, (changeCountByUser.get(uid) ?? 0) + changes);
      }
      if (agg.lastLoginAt) {
        const dt = new Date(agg.lastLoginAt);
        if (!Number.isNaN(dt.getTime())) {
          lastLoginInPeriodByUser.set(uid, dt);
        }
      }
    }

    for (const agg of historyAggRows) {
      const uid = Number(agg.actedBy);
      if (!uid) continue;
      const changes = Number(agg.changeCount ?? 0) || 0;
      if (changes > 0) {
        changeCountByUser.set(uid, (changeCountByUser.get(uid) ?? 0) + changes);
      }
    }

    const allFeedRows: AdminActivityFeedRow[] = [];

    for (const row of auditRows) {
      if (row.action === AuditAction.WORKFLOW_TRANSITION) {
        continue;
      }

      const category: ActivityReportCategory =
        row.action === AuditAction.LOGIN
          ? 'LOGIN'
          : row.entityName.startsWith('notesheet')
            ? 'NOTESHEET_CHANGE'
            : 'ADMIN_ACTION';

      allFeedRows.push({
        id: `audit-${row.id}`,
        source: 'audit_logs',
        timestamp: row.createdAt,
        actorUserId: row.actorUserId,
        actorName: row.actorUser?.fullName ?? 'System',
        actorEmail: row.actorUser?.email ?? null,
        actorRole: row.actorUser?.role?.code ?? null,
        category,
        action: row.action,
        targetLabel:
          category === 'LOGIN'
            ? 'ERP Session'
            : `${row.entityName} #${row.entityId}`,
        details: this.formatAuditDetails(row),
        notesheetId:
          row.entityName === TABLE_NAMES.NOTESHEETS && Number(row.entityId) > 0
            ? Number(row.entityId)
            : null,
        outwardNumber: null,
        ipAddress: row.ipAddress,
      });
    }

    for (const row of historyRows) {
      const diffText = row.changeSummary?.changedFields?.length
        ? formatChangeSummaryReadable(row.changeSummary)
        : null;
      const routeText =
        row.fromRole || row.toRole
          ? `${row.fromRole ?? '—'} -> ${row.toRole ?? '—'}`
          : null;
      const detailParts = [
        routeText ? `Stage: ${routeText}` : null,
        diffText,
        row.remarks?.trim() ? `Remarks: ${row.remarks.trim()}` : null,
      ].filter(Boolean);

      allFeedRows.push({
        id: `history-${row.id}`,
        source: 'notesheet_history',
        timestamp: row.actedAt,
        actorUserId: row.actedBy,
        actorName: row.actedByUser?.fullName ?? `User #${row.actedBy}`,
        actorEmail: row.actedByUser?.email ?? null,
        actorRole: row.actedByUser?.role?.code ?? null,
        category: 'NOTESHEET_CHANGE',
        action: row.action,
        targetLabel: row.notesheet?.outwardNumber
          ? `${row.notesheet.outwardNumber} (v${row.version})`
          : `Notesheet #${row.notesheetId} (v${row.version})`,
        details:
          detailParts.length > 0
            ? detailParts.join(' | ')
            : row.notesheet?.subject ?? 'Workflow update',
        notesheetId: row.notesheetId,
        outwardNumber: row.notesheet?.outwardNumber ?? null,
        ipAddress: null,
      });
    }

    const filteredFeed = allFeedRows
      .filter((entry) => {
        if (actionType !== 'ALL' && entry.category !== actionType) {
          return false;
        }
        if (!normalizedSearch) return true;
        return (
          entry.actorName.toLowerCase().includes(normalizedSearch) ||
          (entry.actorEmail ?? '').toLowerCase().includes(normalizedSearch) ||
          entry.action.toLowerCase().includes(normalizedSearch) ||
          entry.targetLabel.toLowerCase().includes(normalizedSearch) ||
          entry.details.toLowerCase().includes(normalizedSearch) ||
          (entry.outwardNumber ?? '').toLowerCase().includes(normalizedSearch)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      );

    const userLoginSummary: AdminUserLoginSummaryRow[] = users
      .filter((u) => {
        if (!normalizedSearch) return true;
        return (
          u.fullName.toLowerCase().includes(normalizedSearch) ||
          u.email.toLowerCase().includes(normalizedSearch) ||
          (u.employeeCode ?? '').toLowerCase().includes(normalizedSearch) ||
          (u.role?.code ?? '').toLowerCase().includes(normalizedSearch) ||
          (u.department?.code ?? '').toLowerCase().includes(normalizedSearch) ||
          (u.department?.name ?? '').toLowerCase().includes(normalizedSearch)
        );
      })
      .map((u) => ({
        userId: u.id,
        fullName: u.fullName,
        email: u.email,
        employeeCode: u.employeeCode,
        roleCode: u.role?.code ?? null,
        roleName: u.role?.name ?? null,
        departmentCode: u.department?.code ?? null,
        departmentName: u.department?.name ?? null,
        isActive: u.isActive,
        totalLogins: loginCountByUser.get(u.id) ?? 0,
        lastLoginAt: lastLoginInPeriodByUser.get(u.id) ?? u.lastLoginAt,
        totalChangesLogged: changeCountByUser.get(u.id) ?? 0,
      }))
      .sort(
        (a, b) =>
          b.totalLogins +
            b.totalChangesLogged -
            (a.totalLogins + a.totalChangesLogged) || a.userId - b.userId,
      );

    const totalLoginsInPeriod =
      !normalizedSearch && (actionType === 'ALL' || actionType === 'LOGIN')
        ? Array.from(loginCountByUser.values()).reduce((sum, n) => sum + n, 0)
        : filteredFeed.filter((r) => r.category === 'LOGIN').length;
    const totalChangesLogged =
      !normalizedSearch && actionType === 'ALL'
        ? Array.from(changeCountByUser.values()).reduce((sum, n) => sum + n, 0)
        : filteredFeed.filter((r) => r.category !== 'LOGIN').length;
    const activeUsersLoggedIn = users.filter(
      (u) => u.isActive && (loginCountByUser.get(u.id) ?? 0) > 0,
    ).length;

    let topActiveUser: AdminActivityReportResult['kpis']['topActiveUser'] =
      null;
    for (const u of users) {
      const loginCount = loginCountByUser.get(u.id) ?? 0;
      const changeCount = changeCountByUser.get(u.id) ?? 0;
      const activityCount = loginCount + changeCount;
      if (
        activityCount > 0 &&
        (!topActiveUser || activityCount > topActiveUser.activityCount)
      ) {
        topActiveUser = {
          userId: u.id,
          fullName: u.fullName,
          email: u.email,
          roleCode: u.role?.code ?? null,
          activityCount,
          loginCount,
          changeCount,
        };
      }
    }

    return {
      filters: {
        fromDate: query.fromDate ?? null,
        toDate: query.toDate ?? null,
        userId: query.userId ?? null,
        roleCode: query.roleCode ?? null,
        actionType,
        search: query.search?.trim() || null,
      },
      kpis: {
        totalLoginsInPeriod,
        activeUsersLoggedIn,
        totalChangesLogged,
        topActiveUser,
      },
      userLoginSummary,
      activityFeed: filteredFeed.slice(0, feedLimit),
    };
  }

  async getOverview(scope: TenantScope): Promise<AdminOverviewResult> {
    const [roles, departments, users, systemInfo] = await Promise.all([
      this.listRoles(scope),
      this.listDepartments(scope),
      this.listUsers({ page: 1, limit: 25 }, scope),
      this.getSystemInfo(scope),
    ]);

    return {
      roles,
      departments,
      users,
      systemInfo,
    };
  }

  async listProfileChangeRequests(
    query: ListAdminProfileChangeRequestsQueryDto,
    scope: TenantScope,
  ): Promise<ProfileChangeRequest[]> {
    const qb = this.profileChangeRequestRepository
      .createQueryBuilder('req')
      .innerJoin('req.user', 'user')
      .leftJoin('user.role', 'role')
      .leftJoin('user.institute', 'institute')
      .leftJoin('user.department', 'department')
      .leftJoin('user.office', 'office')
      .leftJoin('req.assignedToUser', 'assignedToUser')
      .leftJoin('req.reviewedByUser', 'reviewedByUser')
      .select([
        'req',
        'user.id',
        'user.fullName',
        'user.email',
        'user.employeeCode',
        'user.roleId',
        'user.instituteId',
        'user.departmentId',
        'user.officeId',
        'role.id',
        'role.code',
        'role.name',
        'institute.id',
        'institute.code',
        'institute.name',
        'institute.type',
        'department.id',
        'department.code',
        'department.name',
        'department.type',
        'office.id',
        'office.code',
        'office.name',
        'office.type',
        'assignedToUser.id',
        'assignedToUser.fullName',
        'assignedToUser.email',
        'reviewedByUser.id',
        'reviewedByUser.fullName',
        'reviewedByUser.email',
      ])
      .where('req.universityId = :universityId', {
        universityId: scope.universityId,
      });

    if (query.status) {
      qb.andWhere('req.status = :status', { status: query.status });
    }
    if (query.category) {
      qb.andWhere('req.requestCategory = :category', {
        category: query.category,
      });
    }
    if (query.assignedToUserId) {
      qb.andWhere(
        '(req.assignedToUserId = :assignedToUserId OR (req.assignedToUserId IS NULL AND req.reviewedBy = :assignedToUserId AND req.status IN (:...terminalStatuses)))',
        {
          assignedToUserId: query.assignedToUserId,
          terminalStatuses: [
            ProfileChangeRequestStatus.RESOLVED,
            ProfileChangeRequestStatus.REJECTED,
          ],
        },
      );
    }
    if (query.fromDate) {
      const from = new Date(query.fromDate);
      if (!Number.isNaN(from.getTime())) {
        qb.andWhere('req.createdAt >= :fromDate', { fromDate: from });
      }
    }
    if (query.toDate) {
      const to = new Date(query.toDate);
      if (!Number.isNaN(to.getTime())) {
        if (query.toDate.length <= 10) {
          to.setHours(23, 59, 59, 999);
        }
        qb.andWhere('req.createdAt <= :toDate', { toDate: to });
      }
    }
    if (query.search?.trim()) {
      const search = `%${escapeLikePattern(query.search.trim())}%`;
      qb.andWhere(
        "(req.ticketCode LIKE :search ESCAPE '\\\\' OR req.requestedDetails LIKE :search ESCAPE '\\\\' OR req.reason LIKE :search ESCAPE '\\\\' OR user.fullName LIKE :search ESCAPE '\\\\' OR user.email LIKE :search ESCAPE '\\\\')",
        { search },
      );
    }

    return qb
      .orderBy('req.createdAt', 'DESC')
      .addOrderBy('req.id', 'DESC')
      .take(200)
      .getMany();
  }

  async updateProfileChangeRequest(
    id: number,
    dto: UpdateAdminProfileChangeRequestDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<ProfileChangeRequest> {
    const updatedId = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ProfileChangeRequest);
      const req = await repo.findOne({
        where: { id, universityId: scope.universityId },
      });
      if (!req) {
        throw new NotFoundException(`Ticket #${id} not found`);
      }

      if (dto.assignedToUserId !== undefined && dto.assignedToUserId !== null) {
        const assignee = await manager.getRepository(User).findOne({
          where: { id: dto.assignedToUserId, universityId: scope.universityId },
          select: ['id'],
        });
        if (!assignee) {
          throw new NotFoundException(
            `Assignee user #${dto.assignedToUserId} not found`,
          );
        }
      }

      const oldValues = {
        ticketCode: req.ticketCode,
        status: req.status,
        assignedToUserId: req.assignedToUserId,
        resolutionNote: req.resolutionNote ?? req.adminNotes,
        assignedAt: req.assignedAt,
        resolvedAt: req.resolvedAt,
      };

      const now = new Date();
      if (dto.assignedToUserId !== undefined) {
        const assigneeChanged = dto.assignedToUserId !== req.assignedToUserId;
        req.assignedToUserId = dto.assignedToUserId;
        if (dto.assignedToUserId === null) {
          req.assignedAt = null;
        } else if (assigneeChanged || !req.assignedAt) {
          req.assignedAt = now;
        }
      }

      if (dto.status !== undefined) {
        req.status = dto.status;
        if (
          dto.status === ProfileChangeRequestStatus.RESOLVED ||
          dto.status === ProfileChangeRequestStatus.REJECTED
        ) {
          req.resolvedAt = req.resolvedAt ?? now;
          req.reviewedBy = actor.userId;
          req.reviewedAt = now;
          if (!req.assignedToUserId && dto.assignedToUserId === undefined) {
            req.assignedToUserId = actor.userId;
            req.assignedAt = req.assignedAt ?? now;
          }
        } else {
          req.resolvedAt = null;
          req.reviewedBy =
            dto.status === ProfileChangeRequestStatus.OPEN
              ? null
              : actor.userId;
          req.reviewedAt =
            dto.status === ProfileChangeRequestStatus.OPEN ? null : now;
          if (
            dto.status === ProfileChangeRequestStatus.IN_PROGRESS &&
            !req.assignedToUserId &&
            dto.assignedToUserId === undefined
          ) {
            req.assignedToUserId = actor.userId;
            req.assignedAt = req.assignedAt ?? now;
          }
        }
      }

      const nextNote =
        dto.resolutionNote !== undefined
          ? dto.resolutionNote?.trim() || null
          : dto.adminNotes !== undefined
            ? dto.adminNotes?.trim() || null
            : undefined;
      if (nextNote !== undefined) {
        req.resolutionNote = nextNote;
        req.adminNotes = nextNote;
      }

      const saved = await repo.save(req);

      await this.auditService.log(
        {
          universityId: scope.universityId,
          userId: actor.userId,
          action: AuditAction.UPDATE,
          tableName: TABLE_NAMES.PROFILE_CHANGE_REQUESTS,
          recordId: saved.id,
          oldValues,
          newValues: {
            ticketCode: saved.ticketCode,
            status: saved.status,
            assignedToUserId: saved.assignedToUserId,
            resolutionNote: saved.resolutionNote,
            assignedAt: saved.assignedAt,
            resolvedAt: saved.resolvedAt,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return saved.id;
    });

    const loaded = await this.profileChangeRequestRepository.findOne({
      where: { id: updatedId, universityId: scope.universityId },
      relations: {
        user: { role: true, institute: true, department: true, office: true },
        assignedToUser: true,
        reviewedByUser: true,
      },
    });
    if (!loaded) {
      throw new NotFoundException(`Ticket #${updatedId} not found`);
    }

    const statusLabelMap: Record<ProfileChangeRequestStatus, string> = {
      [ProfileChangeRequestStatus.OPEN]: 'Open',
      [ProfileChangeRequestStatus.IN_PROGRESS]: 'In Progress',
      [ProfileChangeRequestStatus.RESOLVED]: 'Resolved',
      [ProfileChangeRequestStatus.REJECTED]: 'Rejected',
    };
    const statusLabel = statusLabelMap[loaded.status] ?? loaded.status;
    const notePart = loaded.resolutionNote
      ? ` Note: ${loaded.resolutionNote}`
      : '';
    await this.notificationsService.notifyUsers({
      universityId: scope.universityId,
      userIds: [loaded.userId],
      excludeUserId: actor.userId,
      type: 'TICKET_UPDATED',
      title: `Ticket ${loaded.ticketCode} ${statusLabel}`,
      message: `Your profile / assignment update request is now ${statusLabel}.${notePart}`,
      targetUrl: '/profile',
    });

    return loaded;
  }

  async getTicketsWorkReport(
    query: GetAdminTicketsWorkReportQueryDto,
    scope: TenantScope,
  ): Promise<AdminTicketsWorkReportResult> {
    const [tickets, adminUsers] = await Promise.all([
      this.listProfileChangeRequests(
        {
          fromDate: query.fromDate,
          toDate: query.toDate,
          assignedToUserId: query.assignedToUserId,
          category: query.category,
        },
        scope,
      ),
      this.userRepository
        .createQueryBuilder('u')
        .innerJoinAndSelect('u.role', 'role')
        .where('u.universityId = :universityId', {
          universityId: scope.universityId,
        })
        .andWhere('u.isActive = :isActive', { isActive: true })
        .andWhere('u.isSuperAdmin = :isSuperAdmin', { isSuperAdmin: false })
        .andWhere('role.code = :adminRole', { adminRole: RoleCode.ADMIN })
        .orderBy('u.fullName', 'ASC')
        .getMany(),
    ]);

    const categories = Object.values(ProfileChangeRequestCategory);
    const emptyCategoryMap = (): Record<ProfileChangeRequestCategory, number> => ({
      PERSONAL_DETAILS: 0,
      ORGANIZATIONAL_UNIT: 0,
      ROLE_SCOPE: 0,
      CONTACT_INFO: 0,
      OTHER: 0,
    });

    const memberBuckets = new Map<
      number | 'UNASSIGNED',
      AdminItMemberWorkRow & { _resHoursSum: number; _resHoursCount: number }
    >();

    for (const adminUser of adminUsers) {
      if (
        query.assignedToUserId &&
        adminUser.id !== query.assignedToUserId
      ) {
        continue;
      }
      memberBuckets.set(adminUser.id, {
        assigneeUserId: adminUser.id,
        fullName: adminUser.fullName,
        email: adminUser.email,
        roleCode: adminUser.role?.code ?? RoleCode.ADMIN,
        totalAssigned: 0,
        openCount: 0,
        inProgressCount: 0,
        resolvedCount: 0,
        rejectedCount: 0,
        avgResolutionHours: null,
        byCategory: emptyCategoryMap(),
        _resHoursSum: 0,
        _resHoursCount: 0,
      });
    }

    let openTickets = 0;
    let inProgressTickets = 0;
    let resolvedTickets = 0;
    let rejectedTickets = 0;
    let unassignedTickets = 0;
    let overallResSum = 0;
    let overallResCount = 0;

    const knownCategorySet = new Set<string>(categories);
    const normalizeCategoryKey = (
      raw: string | null | undefined,
    ): ProfileChangeRequestCategory => {
      if (raw && knownCategorySet.has(raw)) {
        return raw as ProfileChangeRequestCategory;
      }
      return ProfileChangeRequestCategory.OTHER;
    };

    const categoryTotals = new Map<
      string,
      { total: number; resolved: number; pending: number }
    >();
    for (const cat of categories) {
      categoryTotals.set(cat, { total: 0, resolved: 0, pending: 0 });
    }

    for (const t of tickets) {
      const rawCategory = t.requestCategory || ProfileChangeRequestCategory.OTHER;
      const catEntry = categoryTotals.get(rawCategory) ?? {
        total: 0,
        resolved: 0,
        pending: 0,
      };
      catEntry.total += 1;

      if (t.status === ProfileChangeRequestStatus.OPEN) {
        openTickets += 1;
        catEntry.pending += 1;
      } else if (t.status === ProfileChangeRequestStatus.IN_PROGRESS) {
        inProgressTickets += 1;
        catEntry.pending += 1;
      } else if (t.status === ProfileChangeRequestStatus.RESOLVED) {
        resolvedTickets += 1;
        catEntry.resolved += 1;
      } else if (t.status === ProfileChangeRequestStatus.REJECTED) {
        rejectedTickets += 1;
      }
      categoryTotals.set(rawCategory, catEntry);

      const isActiveTicket =
        t.status === ProfileChangeRequestStatus.OPEN ||
        t.status === ProfileChangeRequestStatus.IN_PROGRESS;
      const effectiveHandlerId =
        t.assignedToUserId ?? (!isActiveTicket ? t.reviewedBy : null);
      const effectiveHandlerUser =
        t.assignedToUser ?? (!isActiveTicket ? t.reviewedByUser : null);

      if (isActiveTicket && !effectiveHandlerId) {
        unassignedTickets += 1;
      }

      let resHours: number | null = null;
      if (
        t.resolvedAt &&
        t.createdAt &&
        (t.status === ProfileChangeRequestStatus.RESOLVED ||
          t.status === ProfileChangeRequestStatus.REJECTED)
      ) {
        const diffHrs = Math.max(
          0,
          (t.resolvedAt.getTime() - t.createdAt.getTime()) / (1000 * 60 * 60),
        );
        resHours = diffHrs;
        overallResSum += diffHrs;
        overallResCount += 1;
      }

      const key: number | 'UNASSIGNED' = effectiveHandlerId ?? 'UNASSIGNED';
      let bucket = memberBuckets.get(key);
      if (!bucket) {
        bucket = {
          assigneeUserId: effectiveHandlerId ?? null,
          fullName: effectiveHandlerUser?.fullName ?? 'Unassigned Active Queue',
          email: effectiveHandlerUser?.email ?? null,
          roleCode: null,
          totalAssigned: 0,
          openCount: 0,
          inProgressCount: 0,
          resolvedCount: 0,
          rejectedCount: 0,
          avgResolutionHours: null,
          byCategory: emptyCategoryMap(),
          _resHoursSum: 0,
          _resHoursCount: 0,
        };
        memberBuckets.set(key, bucket);
      }

      bucket.totalAssigned += 1;
      const catBucketKey = normalizeCategoryKey(t.requestCategory);
      bucket.byCategory[catBucketKey] =
        (bucket.byCategory[catBucketKey] ?? 0) + 1;
      if (t.status === ProfileChangeRequestStatus.OPEN) bucket.openCount += 1;
      if (t.status === ProfileChangeRequestStatus.IN_PROGRESS) {
        bucket.inProgressCount += 1;
      }
      if (t.status === ProfileChangeRequestStatus.RESOLVED) {
        bucket.resolvedCount += 1;
      }
      if (t.status === ProfileChangeRequestStatus.REJECTED) {
        bucket.rejectedCount += 1;
      }
      if (resHours !== null) {
        bucket._resHoursSum += resHours;
        bucket._resHoursCount += 1;
      }
    }

    const memberSummary: AdminItMemberWorkRow[] = Array.from(
      memberBuckets.values(),
    ).map(({ _resHoursSum, _resHoursCount, ...rest }) => ({
      ...rest,
      avgResolutionHours:
        _resHoursCount > 0
          ? Number((_resHoursSum / _resHoursCount).toFixed(2))
          : null,
    }));

    return {
      filters: {
        fromDate: query.fromDate ?? null,
        toDate: query.toDate ?? null,
        assignedToUserId: query.assignedToUserId ?? null,
        category: query.category ?? null,
      },
      kpis: {
        totalTickets: tickets.length,
        openTickets,
        inProgressTickets,
        resolvedTickets,
        rejectedTickets,
        unassignedTickets,
        avgResolutionHours:
          overallResCount > 0
            ? Number((overallResSum / overallResCount).toFixed(2))
            : null,
      },
      memberSummary,
      categoryBreakdown: Array.from(categoryTotals.entries()).map(
        ([category, counts]) => ({
          category,
          ...counts,
        }),
      ),
    };
  }

  private toSafeStudent(user: User): AdminSafeStudent {
    const mentorStatus: AdminStudentMentorStatus = !user.counselorId
      ? 'UNASSIGNED'
      : !user.counselor || !user.counselor.isActive
        ? 'INACTIVE_MENTOR'
        : 'ASSIGNED';

    return {
      id: user.id,
      universityId: user.universityId,
      fullName: user.fullName,
      enrollmentNo: user.enrollmentNo ?? null,
      email: user.email,
      phone: user.phone ?? user.mobileNumber ?? null,
      semester: user.semester ?? null,
      batchYear: user.batchYear ?? null,
      program: user.program ?? null,
      isActive: Boolean(user.isActive),
      instituteId: user.instituteId ?? null,
      departmentId: user.departmentId ?? null,
      counselorId: user.counselorId ?? null,
      mentorStatus,
      institute: this.toUnitSummary(user.institute),
      department: this.toUnitSummary(user.department),
      mentor: user.counselor
        ? {
            id: user.counselor.id,
            fullName: user.counselor.fullName,
            email: user.counselor.email,
            designation: user.counselor.designation ?? null,
            roleCode: user.counselor.role?.code ?? null,
            roleName: user.counselor.role?.name ?? null,
            departmentName: user.counselor.department?.name ?? null,
            isActive: Boolean(user.counselor.isActive),
          }
        : null,
      lastLoginAt: user.lastLoginAt ?? null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private async ensureStudentRole(universityId: number): Promise<Role> {
    let role = await this.roleRepository.findOne({
      where: { universityId, code: RoleCode.STUDENT },
    });
    if (!role) {
      role = await this.roleRepository.save(
        this.roleRepository.create({
          universityId,
          code: RoleCode.STUDENT,
          name: 'Student',
          description:
            'Student portal access for academic profile and assigned mentor summary',
          hierarchyLevel: 8,
          isSystem: true,
        }),
      );
    }
    return role;
  }

  private async resolveMentorInTenant(
    counselorId: number,
    universityId: number,
  ): Promise<User> {
    const mentor = await this.userRepository.findOne({
      where: { id: counselorId, universityId, isActive: true },
      relations: { role: true, department: true },
    });
    if (!mentor || mentor.role?.code === RoleCode.STUDENT) {
      throw new BadRequestException(
        `Assigned mentor #${counselorId} was not found or is not an active staff/faculty member`,
      );
    }
    return mentor;
  }

  async listStudentMentors(
    scope: TenantScope,
  ): Promise<AdminSafeStudentMentor[]> {
    const [users, menteeCountMap] = await Promise.all([
      this.userRepository
        .createQueryBuilder('u')
        .innerJoin('u.role', 'role')
        .leftJoin('u.department', 'department')
        .select([
          'u.id',
          'u.fullName',
          'u.email',
          'u.designation',
          'role.code',
          'role.name',
          'department.name',
        ])
        .where('u.universityId = :universityId', {
          universityId: scope.universityId,
        })
        .andWhere('u.isActive = :isActive', { isActive: true })
        .andWhere('role.code IN (:...mentorRoles)', {
          mentorRoles: [
            RoleCode.FACULTY,
            RoleCode.HOD,
            RoleCode.HOI,
            RoleCode.ACADEMIC_HEAD,
          ],
        })
        .orderBy('u.fullName', 'ASC')
        .getMany(),
      this.getMenteeCountsByMentorId(scope.universityId),
    ]);

    return users.map((u) => {
      const counts = menteeCountMap.get(u.id);
      return {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        designation: u.designation ?? null,
        roleCode: u.role?.code ?? null,
        roleName: u.role?.name ?? null,
        departmentName: u.department?.name ?? null,
        menteeCount: counts?.total ?? 0,
        activeMenteeCount: counts?.active ?? 0,
      };
    });
  }

  private buildFilteredStudentsQuery(
    query: ListAdminStudentsQueryDto,
    universityId: number,
  ) {
    const qb = this.userRepository
      .createQueryBuilder('user')
      .innerJoin('user.role', 'role', 'role.code = :studentRole', {
        studentRole: RoleCode.STUDENT,
      })
      .leftJoin('user.institute', 'institute')
      .leftJoin('user.department', 'department')
      .leftJoin('user.counselor', 'counselor')
      .leftJoin('counselor.role', 'counselorRole')
      .leftJoin('counselor.department', 'counselorDepartment')
      .select([
        'user.id',
        'user.universityId',
        'user.fullName',
        'user.enrollmentNo',
        'user.email',
        'user.phone',
        'user.semester',
        'user.batchYear',
        'user.program',
        'user.isActive',
        'user.instituteId',
        'user.departmentId',
        'user.counselorId',
        'user.lastLoginAt',
        'user.createdAt',
        'user.updatedAt',
        'role.id',
        'role.code',
        'institute.id',
        'institute.code',
        'institute.name',
        'institute.type',
        'department.id',
        'department.code',
        'department.name',
        'department.type',
        'counselor.id',
        'counselor.fullName',
        'counselor.email',
        'counselor.designation',
        'counselor.isActive',
        'counselorRole.code',
        'counselorRole.name',
        'counselorDepartment.name',
      ])
      .where('user.universityId = :universityId', {
        universityId,
      });

    if (query.instituteId) {
      qb.andWhere('user.instituteId = :instituteId', {
        instituteId: query.instituteId,
      });
    }
    if (query.departmentId) {
      qb.andWhere('user.departmentId = :departmentId', {
        departmentId: query.departmentId,
      });
    }
    if (query.semester !== undefined) {
      qb.andWhere('user.semester = :semester', { semester: query.semester });
    }
    if (query.isActive !== undefined) {
      qb.andWhere('user.isActive = :isActive', { isActive: query.isActive });
    }
    if (query.mentorStatus === 'UNASSIGNED') {
      qb.andWhere('(user.counselorId IS NULL OR counselor.id IS NULL)');
    } else if (query.mentorStatus === 'INACTIVE') {
      qb.andWhere(
        '(user.counselorId IS NOT NULL AND (counselor.id IS NULL OR counselor.isActive = :mentorInactiveFlag))',
        { mentorInactiveFlag: false },
      );
    } else if (query.mentorStatus === 'ASSIGNED') {
      qb.andWhere(
        '(counselor.id IS NOT NULL AND counselor.isActive = :mentorActiveFlag)',
        { mentorActiveFlag: true },
      );
    }
    if (query.search?.trim()) {
      const search = `%${escapeLikePattern(query.search.trim())}%`;
      qb.andWhere(
        "(user.fullName LIKE :search ESCAPE '\\\\' OR user.email LIKE :search ESCAPE '\\\\' OR user.enrollmentNo LIKE :search ESCAPE '\\\\' OR user.phone LIKE :search ESCAPE '\\\\')",
        { search },
      );
    }

    return qb;
  }

  async listStudents(
    query: ListAdminStudentsQueryDto,
    scope: TenantScope,
  ): Promise<PaginatedAdminResult<AdminSafeStudent>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;

    const qb = this.buildFilteredStudentsQuery(query, scope.universityId)
      .orderBy('user.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    return {
      data: rows.map((u) => this.toSafeStudent(u)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async exportStudentsCsv(
    query: ListAdminStudentsQueryDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<AdminCsvExportResult> {
    const rows = await this.buildFilteredStudentsQuery(query, scope.universityId)
      .orderBy('user.id', 'DESC')
      .take(MAX_CSV_EXPORT_ROWS)
      .getMany();

    const safeRows = rows.map((u) => this.toSafeStudent(u));
    const csv = serializeCsv<AdminSafeStudent>(
      [
        { header: 'Enrollment No.', value: (s) => s.enrollmentNo ?? '' },
        { header: 'Full Name', value: (s) => s.fullName },
        { header: 'Official Email', value: (s) => s.email },
        {
          header: 'Institute',
          value: (s) =>
            s.institute ? `${s.institute.name} (${s.institute.code})` : '',
        },
        {
          header: 'Department',
          value: (s) =>
            s.department ? `${s.department.name} (${s.department.code})` : '',
        },
        { header: 'Semester', value: (s) => s.semester ?? '' },
        { header: 'Batch', value: (s) => s.batchYear ?? '' },
        {
          header: 'Assigned Mentor Name',
          value: (s) => s.mentor?.fullName ?? 'Unassigned',
        },
        { header: 'Assigned Mentor Email', value: (s) => s.mentor?.email ?? '' },
        {
          header: 'Status',
          value: (s) => (s.isActive ? 'Active' : 'Inactive'),
        },
        {
          header: 'Created At',
          value: (s) => (s.createdAt ? s.createdAt.toISOString() : ''),
        },
      ],
      safeRows,
    );

    const dateTag = new Date().toISOString().slice(0, 10);
    await this.auditService.log({
      universityId: scope.universityId,
      userId: actor.userId,
      action: AuditAction.UPDATE,
      tableName: TABLE_NAMES.USERS,
      recordId: actor.userId,
      newValues: {
        event: 'CSV_EXPORT',
        target: 'STUDENTS',
        rowCount: safeRows.length,
        truncated: safeRows.length >= MAX_CSV_EXPORT_ROWS,
        filters: {
          search: query.search?.trim() || null,
          instituteId: query.instituteId ?? null,
          departmentId: query.departmentId ?? null,
          semester: query.semester ?? null,
          isActive: query.isActive ?? null,
          mentorStatus: query.mentorStatus ?? null,
        },
      },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return {
      csv,
      filename: `students_export_${dateTag}.csv`,
      rowCount: safeRows.length,
    };
  }

  async createStudent(
    dto: CreateAdminStudentDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<AdminSafeStudent> {
    await assertTenantUserQuota(this.dataSource, scope.universityId, 1);
    const email = dto.email.trim().toLowerCase();
    const enrollmentNo = dto.enrollmentNo.trim().toUpperCase();
    const studentRole = await this.ensureStudentRole(scope.universityId);

    const [existingEmail, existingEnroll] = await Promise.all([
      this.userRepository.findOne({
        where: { universityId: scope.universityId, email },
      }),
      this.userRepository.findOne({
        where: { universityId: scope.universityId, enrollmentNo },
      }),
    ]);

    if (existingEmail) {
      throw new ConflictException(`A user with email '${email}' already exists`);
    }
    if (existingEnroll) {
      throw new ConflictException(
        `Enrollment number '${enrollmentNo}' is already assigned`,
      );
    }

    const [institute, department, mentor] = await Promise.all([
      dto.instituteId
        ? this.resolveDepartmentInTenant(dto.instituteId, scope.universityId)
        : Promise.resolve(null),
      dto.departmentId
        ? this.resolveDepartmentInTenant(dto.departmentId, scope.universityId)
        : Promise.resolve(null),
      dto.counselorId
        ? this.resolveMentorInTenant(dto.counselorId, scope.universityId)
        : Promise.resolve(null),
    ]);

    const effectiveInstituteId =
      institute?.id ??
      (department?.type === DepartmentType.INSTITUTE
        ? department.id
        : department?.parentId ?? null);

    const effectivePassword =
      dto.autoGeneratePassword === true || !dto.password?.trim()
        ? generateStrongTemporaryPassword(12)
        : dto.password.trim();
    const passwordHash = await bcrypt.hash(effectivePassword, 10);
    const cleanPhone = dto.phone?.trim() || null;

    const saved = await this.userRepository.save(
      this.userRepository.create({
        universityId: scope.universityId,
        roleId: studentRole.id,
        instituteId: effectiveInstituteId,
        departmentId: department?.id ?? null,
        officeId: null,
        counselorId: mentor?.id ?? null,
        accessScope: AccessScope.DEPARTMENT,
        permissions: normalizeUserPermissions(undefined, RoleCode.STUDENT),
        assignmentEffectiveFrom: new Date(),
        canViewPriorHistory: false,
        canRouteDirectRegistrar: false,
        fullName: dto.fullName.trim(),
        enrollmentNo,
        email,
        phone: cleanPhone,
        mobileNumber: cleanPhone,
        semester: dto.semester ?? null,
        batchYear: dto.batchYear?.trim() || null,
        program: dto.program?.trim() || null,
        passwordHash,
        isActive: dto.isActive ?? true,
        isSuperAdmin: false,
      }),
    );

    await this.auditService.log({
      universityId: scope.universityId,
      userId: actor.userId,
      action: AuditAction.CREATE,
      tableName: TABLE_NAMES.USERS,
      recordId: saved.id,
      newValues: {
        event: 'PASSWORD_CREATED',
        actionType: 'USER_CREATED',
        targetUserId: saved.id,
        targetUserName: saved.fullName,
        targetUserEmail: saved.email,
        targetRoleCode: RoleCode.STUDENT,
        changedByUserId: actor.userId,
        changedByName: actor.fullName,
        changedByRole: actor.role,
        roleCode: RoleCode.STUDENT,
        fullName: saved.fullName,
        enrollmentNo: saved.enrollmentNo,
        email: saved.email,
        instituteId: saved.instituteId,
        departmentId: saved.departmentId,
        semester: saved.semester,
        batchYear: saved.batchYear,
        counselorId: saved.counselorId,
        isActive: saved.isActive,
        actorRole: actor.role,
      },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    const reloaded = await this.userRepository.findOne({
      where: { id: saved.id, universityId: scope.universityId },
      relations: {
        university: true,
        role: true,
        institute: true,
        department: true,
        counselor: { role: true, department: true },
      },
    });
    if (!reloaded) {
      throw new NotFoundException(`Student #${saved.id} not found after save`);
    }
    const safe = this.toSafeStudent(reloaded);
    const deptLabel =
      [
        reloaded.institute?.name ?? reloaded.institute?.code,
        reloaded.department?.name ?? reloaded.department?.code,
      ]
        .filter(Boolean)
        .join(' / ') || 'Student';
    return {
      ...safe,
      credential: {
        university: reloaded.university
          ? `${reloaded.university.name} (${reloaded.university.code})`
          : actor.universityName || 'University',
        name: reloaded.fullName,
        email: reloaded.enrollmentNo
          ? `${reloaded.enrollmentNo} / ${reloaded.email}`
          : reloaded.email,
        role: 'STUDENT',
        department: deptLabel,
        portalUrl: buildTenantPortalLoginUrl(reloaded.university?.slug || 'ssiu'),
        temporaryPassword: effectivePassword,
      },
    };
  }

  async updateStudent(
    id: number,
    dto: UpdateAdminStudentDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<AdminSafeStudent> {
    const student = await this.userRepository.findOne({
      where: { id, universityId: scope.universityId },
      relations: {
        role: true,
        institute: true,
        department: true,
        counselor: { role: true, department: true },
      },
    });

    if (!student || student.role?.code !== RoleCode.STUDENT) {
      throw new NotFoundException(`Student #${id} not found`);
    }

    const oldValues = {
      fullName: student.fullName,
      enrollmentNo: student.enrollmentNo,
      email: student.email,
      phone: student.phone,
      instituteId: student.instituteId,
      departmentId: student.departmentId,
      semester: student.semester,
      batchYear: student.batchYear,
      program: student.program,
      counselorId: student.counselorId,
      isActive: student.isActive,
    };

    if (dto.email !== undefined) {
      const nextEmail = dto.email.trim().toLowerCase();
      if (nextEmail !== student.email.toLowerCase()) {
        const dup = await this.userRepository.findOne({
          where: { universityId: scope.universityId, email: nextEmail },
        });
        if (dup && dup.id !== student.id) {
          throw new ConflictException(
            `Email '${nextEmail}' is already assigned to another user`,
          );
        }
        student.email = nextEmail;
      }
    }

    if (dto.enrollmentNo !== undefined) {
      const nextEnroll = dto.enrollmentNo.trim().toUpperCase();
      if (!nextEnroll) {
        throw new BadRequestException('Enrollment number cannot be empty');
      }
      if (nextEnroll !== (student.enrollmentNo ?? '').toUpperCase()) {
        const dupEnroll = await this.userRepository.findOne({
          where: {
            universityId: scope.universityId,
            enrollmentNo: nextEnroll,
          },
        });
        if (dupEnroll && dupEnroll.id !== student.id) {
          throw new ConflictException(
            `Enrollment number '${nextEnroll}' is already assigned`,
          );
        }
        student.enrollmentNo = nextEnroll;
      }
    }

    if (dto.fullName !== undefined) student.fullName = dto.fullName.trim();
    if (dto.phone !== undefined) {
      const cleanPhone = dto.phone?.trim() || null;
      student.phone = cleanPhone;
      student.mobileNumber = cleanPhone;
    }
    if (dto.semester !== undefined) student.semester = dto.semester;
    if (dto.batchYear !== undefined) {
      student.batchYear = dto.batchYear?.trim() || null;
    }
    if (dto.program !== undefined) {
      student.program = dto.program?.trim() || null;
    }
    if (dto.isActive !== undefined) {
      student.isActive = dto.isActive;
    }

    if (dto.instituteId !== undefined) {
      if (dto.instituteId === null) {
        student.instituteId = null;
      } else {
        const inst = await this.resolveDepartmentInTenant(
          dto.instituteId,
          scope.universityId,
        );
        student.instituteId = inst.id;
      }
    }

    if (dto.departmentId !== undefined) {
      if (dto.departmentId === null) {
        student.departmentId = null;
      } else {
        const dept = await this.resolveDepartmentInTenant(
          dto.departmentId,
          scope.universityId,
        );
        student.departmentId = dept.id;
        if (dto.instituteId === undefined && !student.instituteId && dept.parentId) {
          student.instituteId = dept.parentId;
        }
      }
    }

    if (dto.counselorId !== undefined) {
      if (dto.counselorId === null) {
        student.counselorId = null;
      } else {
        const mentor = await this.resolveMentorInTenant(
          dto.counselorId,
          scope.universityId,
        );
        student.counselorId = mentor.id;
      }
    }

    let resetStudentPasswordPlaintext: string | null = null;
    if (dto.autoGeneratePassword) {
      resetStudentPasswordPlaintext = generateStrongTemporaryPassword(12);
    } else if (dto.password && dto.password.trim()) {
      resetStudentPasswordPlaintext = dto.password.trim();
    }

    if (resetStudentPasswordPlaintext) {
      student.passwordHash = await bcrypt.hash(resetStudentPasswordPlaintext, 10);
    }

    await this.userRepository.save(student);

    await this.auditService.log({
      universityId: scope.universityId,
      userId: actor.userId,
      action: AuditAction.UPDATE,
      tableName: TABLE_NAMES.USERS,
      recordId: student.id,
      oldValues,
      newValues: {
        fullName: student.fullName,
        enrollmentNo: student.enrollmentNo,
        email: student.email,
        phone: student.phone,
        instituteId: student.instituteId,
        departmentId: student.departmentId,
        semester: student.semester,
        batchYear: student.batchYear,
        program: student.program,
        counselorId: student.counselorId,
        isActive: student.isActive,
        passwordReset: Boolean(resetStudentPasswordPlaintext),
        ...(resetStudentPasswordPlaintext
          ? {
              event: 'ADMIN_PASSWORD_RESET',
              actionType: 'ADMIN_RESET',
              targetUserId: student.id,
              targetUserName: student.fullName,
              targetUserEmail: student.email,
              targetRoleCode: RoleCode.STUDENT,
              changedByUserId: actor.userId,
              changedByName: actor.fullName,
              changedByRole: actor.role,
              actionDetail: 'STUDENT_PASSWORD_RESET',
            }
          : {}),
        actorRole: actor.role,
      },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    const reloaded = await this.userRepository.findOne({
      where: { id: student.id, universityId: scope.universityId },
      relations: {
        university: true,
        role: true,
        institute: true,
        department: true,
        counselor: { role: true, department: true },
      },
    });
    if (!reloaded) {
      throw new NotFoundException(`Student #${student.id} not found`);
    }
    const safeUpdated = this.toSafeStudent(reloaded);
    if (resetStudentPasswordPlaintext) {
      const deptLabel =
        [
          reloaded.institute?.name ?? reloaded.institute?.code,
          reloaded.department?.name ?? reloaded.department?.code,
        ]
          .filter(Boolean)
          .join(' / ') || 'Student';
      return {
        ...safeUpdated,
        credential: {
          university: reloaded.university
            ? `${reloaded.university.name} (${reloaded.university.code})`
            : actor.universityName || 'University',
          name: reloaded.fullName,
          email: reloaded.enrollmentNo
            ? `${reloaded.enrollmentNo} / ${reloaded.email}`
            : reloaded.email,
          role: 'STUDENT',
          department: deptLabel,
          portalUrl: buildTenantPortalLoginUrl(
            reloaded.university?.slug || 'ssiu',
          ),
          temporaryPassword: resetStudentPasswordPlaintext,
        },
      };
    }
    return safeUpdated;
  }

  async bulkImportStudents(
    rawRows: ParsedCsvRow[],
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<BulkStudentImportSummary> {
    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      throw new BadRequestException(
        'No student rows found in CSV file or payload',
      );
    }
    if (rawRows.length > 500) {
      throw new BadRequestException(
        'Maximum 500 student rows can be imported in a single batch',
      );
    }

    const studentRole = await this.ensureStudentRole(scope.universityId);
    const [university, existingUsers, departments, quotaStatus] =
      await Promise.all([
        this.universityRepository.findOne({ where: { id: scope.universityId } }),
        this.userRepository.find({
          where: { universityId: scope.universityId },
          relations: { role: true },
        }),
        this.departmentRepository.find({
          where: { universityId: scope.universityId, isActive: true },
        }),
        getTenantUserQuotaStatus(this.dataSource, scope.universityId),
      ]);

    const uniLabel = university
      ? `${university.name} (${university.code})`
      : actor.universityName || 'University';
    const studentPortalUrl = buildTenantPortalLoginUrl(
      university?.slug || 'ssiu',
    );

    const existingEmails = new Set(
      existingUsers.map((u) => u.email.trim().toLowerCase()),
    );
    const existingEnrollments = new Set(
      existingUsers
        .map((u) => u.enrollmentNo?.trim().toUpperCase())
        .filter((v): v is string => Boolean(v)),
    );
    const mentorByEmail = new Map<string, User>();
    for (const u of existingUsers) {
      if (u.isActive && u.role?.code !== RoleCode.STUDENT) {
        mentorByEmail.set(u.email.trim().toLowerCase(), u);
      }
    }

    const instByCode = new Map<string, Department>();
    const deptByCode = new Map<string, Department>();
    for (const d of departments) {
      const code = d.code.trim().toUpperCase();
      if (d.type === DepartmentType.INSTITUTE) {
        instByCode.set(code, d);
      } else {
        deptByCode.set(code, d);
      }
    }

    const created: BulkStudentImportSummary['created'] = [];
    const createdCredentials: OneTimeCredentialExportItem[] = [];
    const skipped: BulkStudentImportSummary['skipped'] = [];
    const errors: BulkStudentImportSummary['errors'] = [];
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    for (let idx = 0; idx < rawRows.length; idx += 1) {
      const row = rawRows[idx];
      const rowNumber = row.rowNumber ?? idx + 2;
      const enrollmentNo = (row.enrollmentNo ?? '').trim().toUpperCase();
      const fullName = (row.fullName ?? '').trim();
      const email = (row.email ?? '').trim().toLowerCase();
      const rawPw = (row.password ?? '').trim();

      if (!enrollmentNo || !fullName || !email) {
        errors.push({
          rowNumber,
          enrollmentNo,
          email,
          reason:
            'Missing required fields (enrollment_no, full_name, email)',
        });
        continue;
      }

      if (!emailPattern.test(email)) {
        errors.push({
          rowNumber,
          enrollmentNo,
          email,
          reason: `Invalid email format '${email}'`,
        });
        continue;
      }

      if (rawPw && rawPw.length < 6) {
        errors.push({
          rowNumber,
          enrollmentNo,
          email,
          reason: 'Password must be at least 6 characters when provided',
        });
        continue;
      }

      const password = rawPw || generateStrongTemporaryPassword(12);

      if (existingEmails.has(email)) {
        skipped.push({
          rowNumber,
          enrollmentNo,
          email,
          reason: `Email '${email}' already exists`,
        });
        continue;
      }

      if (existingEnrollments.has(enrollmentNo)) {
        skipped.push({
          rowNumber,
          enrollmentNo,
          email,
          reason: `Enrollment '${enrollmentNo}' already exists`,
        });
        continue;
      }

      if (
        quotaStatus.maxUsers > 0 &&
        quotaStatus.currentUsers + created.length >= quotaStatus.maxUsers
      ) {
        errors.push({
          rowNumber,
          enrollmentNo,
          email,
          reason: `Plan user quota limit reached (${quotaStatus.currentUsers + created.length} / ${quotaStatus.maxUsers} users on ${quotaStatus.planName} plan)`,
        });
        continue;
      }

      const instCode = row.instituteCode?.trim().toUpperCase();
      const deptCode = row.departmentCode?.trim().toUpperCase();
      let institute = instCode ? instByCode.get(instCode) ?? null : null;
      const department = deptCode ? deptByCode.get(deptCode) ?? null : null;

      if (instCode && !institute) {
        errors.push({
          rowNumber,
          enrollmentNo,
          email,
          reason: `Unknown or inactive institute_code '${instCode}'`,
        });
        continue;
      }
      if (deptCode && !department) {
        errors.push({
          rowNumber,
          enrollmentNo,
          email,
          reason: `Unknown or inactive department_code '${deptCode}'`,
        });
        continue;
      }
      if (!institute && department?.parentId) {
        institute =
          departments.find((d) => d.id === department.parentId) ?? null;
      }

      let semester: number | null = null;
      if (row.semester && row.semester.trim() !== '') {
        const parsedSem = Number(row.semester.trim());
        if (!Number.isInteger(parsedSem) || parsedSem < 1 || parsedSem > 12) {
          errors.push({
            rowNumber,
            enrollmentNo,
            email,
            reason: `Invalid semester '${row.semester}' (expected 1-12)`,
          });
          continue;
        }
        semester = parsedSem;
      }

      let counselor: User | null = null;
      if (row.mentorEmail && row.mentorEmail.trim() !== '') {
        const mEmail = row.mentorEmail.trim().toLowerCase();
        counselor = mentorByEmail.get(mEmail) ?? null;
        if (!counselor) {
          errors.push({
            rowNumber,
            enrollmentNo,
            email,
            reason: `Active staff mentor with email '${mEmail}' not found`,
          });
          continue;
        }
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const cleanPhone = row.phone?.trim() || null;

      await this.userRepository.save(
        this.userRepository.create({
          universityId: scope.universityId,
          roleId: studentRole.id,
          instituteId: institute?.id ?? null,
          departmentId: department?.id ?? null,
          officeId: null,
          counselorId: counselor?.id ?? null,
          accessScope: AccessScope.DEPARTMENT,
          permissions: normalizeUserPermissions(undefined, RoleCode.STUDENT),
          assignmentEffectiveFrom: new Date(),
          canViewPriorHistory: false,
          canRouteDirectRegistrar: false,
          fullName,
          enrollmentNo,
          email,
          phone: cleanPhone,
          mobileNumber: cleanPhone,
          semester,
          batchYear: row.batchYear?.trim() || null,
          passwordHash,
          isActive: true,
          isSuperAdmin: false,
        }),
      );

      existingEmails.add(email);
      existingEnrollments.add(enrollmentNo);
      created.push({ rowNumber, enrollmentNo, fullName, email });
      const deptLabel =
        [
          institute?.name ?? institute?.code,
          department?.name ?? department?.code,
        ]
          .filter(Boolean)
          .join(' / ') || 'Student';
      createdCredentials.push({
        university: uniLabel,
        name: fullName,
        email: `${enrollmentNo} / ${email}`,
        role: 'STUDENT',
        department: deptLabel,
        portalUrl: studentPortalUrl,
        temporaryPassword: password,
      });
    }

    await this.auditService.log({
      universityId: scope.universityId,
      userId: actor.userId,
      action: AuditAction.CREATE,
      tableName: TABLE_NAMES.USERS,
      recordId: actor.userId,
      newValues: {
        event: 'BULK_PASSWORD_CREATED',
        actionType: 'BULK_USER_CREATED',
        changedByUserId: actor.userId,
        changedByName: actor.fullName,
        changedByRole: actor.role,
        bulkStudentImport: true,
        totalRows: rawRows.length,
        createdCount: created.length,
        skippedCount: skipped.length,
        errorCount: errors.length,
        actorRole: actor.role,
      },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return {
      totalRows: rawRows.length,
      createdCount: created.length,
      skippedCount: skipped.length,
      errorCount: errors.length,
      createdCredentials,
      created,
      skipped,
      errors,
    };
  }
}
