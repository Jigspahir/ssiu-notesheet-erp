import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { DataSource, IsNull, Repository } from 'typeorm';
import {
  DEPARTMENT_SCOPED_ROLES,
  NOTESHEET_WORKFLOW_ORDER,
  TABLE_NAMES,
} from '../../common/constants';
import { AuditAction, DepartmentType, RoleCode } from '../../common/enums';
import {
  AuthenticatedUser,
  RequestMeta,
  TenantScope,
} from '../../common/interfaces';
import { escapeLikePattern } from '../../common/utils';
import { AuditService } from '../audit-logs';
import {
  AuditLog,
  Department,
  Role,
  University,
  User,
} from '../core/entities';
import { Notesheet, NotesheetHistory } from '../notesheets/entities';
import {
  CreateAdminDepartmentDto,
  CreateAdminUserDto,
  ListAdminAuditLogsQueryDto,
  ListAdminNotesheetHistoryQueryDto,
  ListAdminUsersQueryDto,
  UpdateAdminDepartmentDto,
  UpdateAdminUserDto,
} from './dto/admin.dto';

export interface AdminSafeUser {
  id: number;
  universityId: number;
  roleId: number;
  departmentId: number | null;
  employeeCode: string | null;
  fullName: string;
  email: string;
  designation: string | null;
  phone: string | null;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  role: {
    id: number;
    code: RoleCode;
    name: string;
    hierarchyLevel: number;
  } | null;
  department: {
    id: number;
    code: string;
    name: string;
    type: DepartmentType;
  } | null;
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
  ) {}

  private toSafeUser(user: User): AdminSafeUser {
    return {
      id: user.id,
      universityId: user.universityId,
      roleId: user.roleId,
      departmentId: user.departmentId,
      employeeCode: user.employeeCode,
      fullName: user.fullName,
      email: user.email,
      designation: user.designation,
      phone: user.phone,
      isActive: user.isActive,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      role: user.role
        ? {
            id: user.role.id,
            code: user.role.code,
            name: user.role.name,
            hierarchyLevel: user.role.hierarchyLevel,
          }
        : null,
      department: user.department
        ? {
            id: user.department.id,
            code: user.department.code,
            name: user.department.name,
            type: user.department.type,
          }
        : null,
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
      throw new NotFoundException(`Department #${departmentId} not found`);
    }
    return dept;
  }

  async listUsers(
    query: ListAdminUsersQueryDto,
    scope: TenantScope,
  ): Promise<PaginatedAdminResult<AdminSafeUser>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;

    const qb = this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .leftJoinAndSelect('user.department', 'department')
      .where('user.universityId = :universityId', {
        universityId: scope.universityId,
      });

    if (query.roleId) {
      qb.andWhere('user.roleId = :roleId', { roleId: query.roleId });
    }
    if (query.departmentId) {
      qb.andWhere('user.departmentId = :departmentId', {
        departmentId: query.departmentId,
      });
    }
    if (query.isActive !== undefined) {
      qb.andWhere('user.isActive = :isActive', { isActive: query.isActive });
    }
    if (query.search?.trim()) {
      const search = `%${escapeLikePattern(query.search.trim())}%`;
      qb.andWhere(
        "(user.fullName LIKE :search ESCAPE '\\\\' OR user.email LIKE :search ESCAPE '\\\\' OR user.employeeCode LIKE :search ESCAPE '\\\\' OR user.designation LIKE :search ESCAPE '\\\\')",
        { search },
      );
    }

    qb.orderBy('user.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    return {
      data: rows.map((u) => this.toSafeUser(u)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async createUser(
    dto: CreateAdminUserDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<AdminSafeUser> {
    const email = dto.email.trim().toLowerCase();
    const role = await this.resolveRoleInTenant(dto.roleId, scope.universityId);

    if (DEPARTMENT_SCOPED_ROLES.has(role.code) && !dto.departmentId) {
      throw new BadRequestException(
        `Role '${role.code}' requires a department assignment`,
      );
    }

    const department = dto.departmentId
      ? await this.resolveDepartmentInTenant(
          dto.departmentId,
          scope.universityId,
        )
      : null;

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

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const createdId = await this.dataSource.transaction(async (manager) => {
      const userRepo = manager.getRepository(User);
      const saved = await userRepo.save(
        userRepo.create({
          universityId: scope.universityId,
          roleId: role.id,
          departmentId: department?.id ?? null,
          employeeCode,
          fullName: dto.fullName.trim(),
          email,
          passwordHash,
          designation: dto.designation?.trim() || null,
          phone: dto.phone?.trim() || null,
          isActive: dto.isActive ?? true,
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
            fullName: saved.fullName,
            email: saved.email,
            roleId: saved.roleId,
            roleCode: role.code,
            departmentId: saved.departmentId,
            departmentCode: department?.code ?? null,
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
      relations: { role: true, department: true },
    });
    if (!created) {
      throw new NotFoundException(`User #${createdId} not found`);
    }
    return this.toSafeUser(created);
  }

  async updateUser(
    id: number,
    dto: UpdateAdminUserDto,
    actor: AuthenticatedUser,
    scope: TenantScope,
    meta?: RequestMeta,
  ): Promise<AdminSafeUser> {
    await this.dataSource.transaction(async (manager) => {
      const userRepo = manager.getRepository(User);
      const user = await userRepo.findOne({
        where: { id, universityId: scope.universityId },
        relations: { role: true, department: true },
      });
      if (!user) {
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

      if (
        user.id === actor.userId &&
        nextRole &&
        nextRole.code !== RoleCode.ADMIN
      ) {
        throw new BadRequestException(
          'You cannot remove your own ADMIN role while signed in',
        );
      }

      const nextDepartmentId =
        dto.departmentId !== undefined ? dto.departmentId : user.departmentId;

      if (nextRole && DEPARTMENT_SCOPED_ROLES.has(nextRole.code) && !nextDepartmentId) {
        throw new BadRequestException(
          `Role '${nextRole.code}' requires a department assignment`,
        );
      }

      let nextDepartment = user.department;
      if (dto.departmentId !== undefined) {
        nextDepartment =
          dto.departmentId !== null
            ? await this.resolveDepartmentInTenant(
                dto.departmentId,
                scope.universityId,
              )
            : null;
      }

      const oldValues: Record<string, unknown> = {
        fullName: user.fullName,
        roleId: user.roleId,
        roleCode: user.role?.code ?? null,
        departmentId: user.departmentId,
        departmentCode: user.department?.code ?? null,
        designation: user.designation,
        isActive: user.isActive,
      };

      if (dto.fullName !== undefined) user.fullName = dto.fullName.trim();
      if (dto.roleId !== undefined) {
        user.roleId = nextRole.id;
        user.role = nextRole;
      }
      if (dto.departmentId !== undefined) {
        user.departmentId = nextDepartment?.id ?? null;
        user.department = nextDepartment;
      }
      if (dto.designation !== undefined) {
        user.designation = dto.designation?.trim() || null;
      }
      if (dto.phone !== undefined) {
        user.phone = dto.phone?.trim() || null;
      }
      if (dto.isActive !== undefined) {
        user.isActive = dto.isActive;
      }
      if (dto.password) {
        user.passwordHash = await bcrypt.hash(dto.password, 10);
      }

      await userRepo.save(user);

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
            roleId: user.roleId,
            roleCode: nextRole?.code ?? null,
            departmentId: user.departmentId,
            departmentCode: nextDepartment?.code ?? null,
            designation: user.designation,
            isActive: user.isActive,
            passwordReset: Boolean(dto.password),
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );
    });

    const updated = await this.userRepository.findOne({
      where: { id, universityId: scope.universityId },
      relations: { role: true, department: true },
    });
    if (!updated) {
      throw new NotFoundException(`User #${id} not found`);
    }
    return this.toSafeUser(updated);
  }

  async listRoles(scope: TenantScope): Promise<Role[]> {
    return this.roleRepository.find({
      where: [
        { universityId: scope.universityId },
        { universityId: IsNull() },
      ],
      order: { hierarchyLevel: 'ASC', id: 'ASC' },
    });
  }

  async listDepartments(scope: TenantScope): Promise<Department[]> {
    return this.departmentRepository.find({
      where: { universityId: scope.universityId },
      relations: { parent: true },
      order: { type: 'ASC', name: 'ASC' },
    });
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
        `Department with code '${code}' already exists`,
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
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return saved;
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
        throw new NotFoundException(`Department #${id} not found`);
      }

      if (dto.parentId) {
        if (dto.parentId === dept.id) {
          throw new BadRequestException('Department cannot be its own parent');
        }
        await this.resolveDepartmentInTenant(dto.parentId, scope.universityId);
      }

      const oldValues = {
        name: dept.name,
        type: dept.type,
        parentId: dept.parentId,
        isActive: dept.isActive,
      };

      if (dto.name !== undefined) dept.name = dto.name.trim();
      if (dto.type !== undefined) dept.type = dto.type;
      if (dto.parentId !== undefined) dept.parentId = dto.parentId;
      if (dto.isActive !== undefined) dept.isActive = dto.isActive;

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
            name: saved.name,
            type: saved.type,
            parentId: saved.parentId,
            isActive: saved.isActive,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return saved;
    });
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
      });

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
      totalUsers,
      activeUsers,
      totalDepartments,
      totalNotesheets,
      totalAuditLogs,
      totalHistoryEvents,
    ] = await Promise.all([
      this.universityRepository.findOne({ where: { id: scope.universityId } }),
      this.userRepository.count({ where: { universityId: scope.universityId } }),
      this.userRepository.count({
        where: { universityId: scope.universityId, isActive: true },
      }),
      this.departmentRepository.count({
        where: { universityId: scope.universityId },
      }),
      this.notesheetRepository.count({
        where: { universityId: scope.universityId },
      }),
      this.auditLogRepository.count({
        where: { universityId: scope.universityId },
      }),
      this.historyRepository.count({
        where: { universityId: scope.universityId },
      }),
    ]);

    return {
      university: university
        ? {
            id: university.id,
            code: university.code,
            name: university.name,
            shortName: university.shortName,
            domain: university.domain,
            address: university.address,
            isActive: university.isActive,
          }
        : null,
      counts: {
        totalUsers,
        activeUsers,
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
}
