import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { DataSource, Repository } from 'typeorm';
import { ROLE_DEFINITIONS, TABLE_NAMES } from '../../common/constants';
import {
  AccessScope,
  AuditAction,
  DepartmentType,
  RoleCode,
} from '../../common/enums';
import type {
  AuthenticatedUser,
  JwtPayload,
  RequestMeta,
  TenantContext,
} from '../../common/interfaces';
import {
  buildTenantPortalLoginUrl,
  generateStrongTemporaryPassword,
  getDefaultAccessScopeForRole,
  normalizeUserPermissions,
  type OneTimeCredentialExportItem,
} from '../../common/utils';
import {
  isReservedTenantSlug,
  isValidTenantSlugFormat,
  normalizeTenantSlugInput,
  normalizeUniversityCodeInput,
} from '../../common/utils/tenant-slug.util';
import { parseStaffUserImportCsv } from '../admin/helpers/csv-import.helper';
import { AuditService } from '../audit-logs';
import {
  AuditLog,
  Department,
  Role,
  University,
  User,
  UserAssignmentHistory,
} from '../core/entities';
import {
  CreateTenantUserDto,
  CreateUniversityTenantDto,
  ListSecurityLogsQueryDto,
  ResetTenantUserPasswordDto,
  UpdateTenantPasswordPolicyDto,
  UpdateTenantStatusDto,
  UpdateUniversityTenantDto,
} from './dto/tenants.dto';
import {
  TenantDomainProvisioningResult,
  TenantDomainProvisioningService,
} from './tenant-domain-provisioning.service';

export interface PublicTenantBranding {
  id: number;
  slug: string;
  code: string;
  name: string;
  shortName: string | null;
  logoUrl: string | null;
  tagline: string | null;
  allowSelfPasswordChange: boolean;
  isActive: boolean;
}

export interface SuperAdminTenantItem extends PublicTenantBranding {
  domain: string | null;
  address: string | null;
  createdAt: Date;
  updatedAt: Date;
  stats: {
    usersCount: number;
    departmentsCount: number;
    notesheetsCount: number;
  };
  provisioning?: TenantDomainProvisioningResult;
  adminCredential?: OneTimeCredentialExportItem;
}

export interface SuperAdminTenantUserItem {
  id: number;
  universityId: number;
  fullName: string;
  email: string;
  employeeCode: string | null;
  enrollmentNo: string | null;
  designation: string | null;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  role: {
    id: number;
    code: RoleCode;
    name: string;
  } | null;
  institute: { id: number; code: string; name: string } | null;
  department: { id: number; code: string; name: string } | null;
  office: { id: number; code: string; name: string } | null;
}

export interface SuperAdminTenantUsersResponse {
  tenant: PublicTenantBranding;
  totalCount: number;
  activeCount: number;
  users: SuperAdminTenantUserItem[];
}

export interface ResetTenantUserPasswordResponse {
  ok: true;
  userId: number;
  universityId: number;
  email: string;
  fullName: string;
  message: string;
  credential: OneTimeCredentialExportItem;
}

export interface TenantRolesAndUnitsResponse {
  tenant: PublicTenantBranding;
  roles: Array<{
    id: number;
    code: RoleCode;
    name: string;
    hierarchyLevel: number;
  }>;
  orgUnits: Array<{
    id: number;
    code: string;
    name: string;
    type: DepartmentType;
    parentId: number | null;
    isActive: boolean;
  }>;
}

export interface CreateTenantUserResponse {
  user: SuperAdminTenantUserItem;
  credential: OneTimeCredentialExportItem;
}

export interface BulkCreateTenantUsersResponse {
  totalRows: number;
  createdCount: number;
  skippedCount: number;
  errorCount: number;
  createdCredentials: OneTimeCredentialExportItem[];
  skipped: Array<{ rowNumber: number; email: string; reason: string }>;
  errors: Array<{ rowNumber: number; email: string; reason: string }>;
}

export interface ImpersonateTenantAdminResponse {
  accessToken: string;
  expiresInSeconds: number;
  tenantSlug: string;
  universityName: string;
  portalUrl: string;
  impersonatedBy: number;
  targetAdmin: {
    id: number;
    fullName: string;
    email: string;
  };
}

export interface SuperAdminSecurityLogItem {
  id: number;
  createdAt: Date;
  universityId: number | null;
  universityCode: string | null;
  universityName: string | null;
  actionType: string;
  event: string;
  targetUserId: number | null;
  targetUserName: string | null;
  targetUserEmail: string | null;
  targetRoleCode: string | null;
  changedByUserId: number | null;
  changedByName: string | null;
  changedByEmail: string | null;
  changedByRole: string | null;
  impersonatedBy: number | null;
  summary: string;
  ipAddress: string | null;
}

export interface SuperAdminSecurityLogsResponse {
  data: SuperAdminSecurityLogItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

function toPublicBranding(u: University): PublicTenantBranding {
  return {
    id: u.id,
    slug: u.slug,
    code: u.code,
    name: u.name,
    shortName: u.shortName ?? null,
    logoUrl: u.logoUrl ?? null,
    tagline: u.tagline ?? null,
    allowSelfPasswordChange: Boolean(u.allowSelfPasswordChange ?? true),
    isActive: Boolean(u.isActive),
  };
}

@Injectable()
export class TenantsService implements OnModuleInit {
  private readonly logger = new Logger(TenantsService.name);

  constructor(
    @InjectRepository(University)
    private readonly universityRepository: Repository<University>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly domainProvisioningService: TenantDomainProvisioningService,
    private readonly jwtService: JwtService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensurePlatformSuperAdminSetup().catch((err: unknown) => {
      this.logger.warn(
        `Non-fatal platform SUPER_ADMIN startup check warning: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  private async ensurePlatformSuperAdminSetup(): Promise<void> {
    const policyColRows = (await this.dataSource.query(`
      SELECT COUNT(*) AS cnt
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = '${TABLE_NAMES.UNIVERSITIES}'
        AND COLUMN_NAME = 'allow_self_password_change'
    `)) as Array<{ cnt: string | number }>;
    if (Number(policyColRows[0]?.cnt ?? 0) === 0) {
      await this.dataSource.query(`
        ALTER TABLE \`${TABLE_NAMES.UNIVERSITIES}\`
        ADD COLUMN \`allow_self_password_change\` TINYINT(1) NOT NULL DEFAULT 1
      `);
    }

    const colRows = (await this.dataSource.query(`
      SELECT COLUMN_TYPE AS colType
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = '${TABLE_NAMES.ROLES}'
        AND COLUMN_NAME = 'code'
      LIMIT 1
    `)) as Array<{ colType: string }>;

    const currentType = colRows[0]?.colType ?? '';
    if (currentType && !currentType.includes("'SUPER_ADMIN'")) {
      const enumList = Object.values(RoleCode)
        .map((v) => `'${v}'`)
        .join(', ');
      await this.dataSource.query(`
        ALTER TABLE \`${TABLE_NAMES.ROLES}\`
        MODIFY COLUMN \`code\` ENUM(${enumList}) NOT NULL
      `);
      await this.dataSource.query(`
        ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
        MODIFY COLUMN \`current_step_role\` ENUM(${enumList}) NULL
      `);
      await this.dataSource.query(`
        ALTER TABLE \`${TABLE_NAMES.NOTESHEET_HISTORY}\`
        MODIFY COLUMN \`from_role\` ENUM(${enumList}) NULL,
        MODIFY COLUMN \`to_role\` ENUM(${enumList}) NULL
      `);
    }

    const rootUniversity = await this.universityRepository.findOne({
      where: { slug: 'ssiu' },
    });
    if (!rootUniversity) return;

    const roleRepo = this.dataSource.getRepository(Role);
    let superAdminRole = await roleRepo.findOne({
      where: { universityId: rootUniversity.id, code: RoleCode.SUPER_ADMIN },
    });
    if (!superAdminRole) {
      const def = ROLE_DEFINITIONS.find((d) => d.code === RoleCode.SUPER_ADMIN);
      superAdminRole = await roleRepo.save(
        roleRepo.create({
          universityId: rootUniversity.id,
          code: RoleCode.SUPER_ADMIN,
          name: def?.name ?? 'Platform Super Admin',
          description:
            def?.description ??
            'Jay Murlidhar Group SaaS owner managing all onboarded university portals',
          hierarchyLevel: def?.hierarchyLevel ?? 100,
          isSystem: true,
        }),
      );
    }

    // Separate university-level ADMIN accounts from Platform SUPER_ADMIN accounts
    await this.dataSource.query(`
      UPDATE \`${TABLE_NAMES.USERS}\` u
      INNER JOIN \`${TABLE_NAMES.ROLES}\` r ON r.\`id\` = u.\`role_id\`
      SET u.\`is_super_admin\` = 0
      WHERE r.\`code\` = 'ADMIN' AND u.\`is_super_admin\` = 1
    `);
    await this.dataSource.query(`
      UPDATE \`${TABLE_NAMES.USERS}\` u
      INNER JOIN \`${TABLE_NAMES.ROLES}\` r ON r.\`id\` = u.\`role_id\`
      SET u.\`is_super_admin\` = 1
      WHERE (r.\`code\` = 'SUPER_ADMIN' OR UPPER(COALESCE(u.\`employee_code\`, '')) LIKE 'JMG-SADM-%')
        AND u.\`is_super_admin\` = 0
    `);

    const userRepo = this.dataSource.getRepository(User);
    const configuredEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
    const configuredPassword = process.env.SUPER_ADMIN_PASSWORD?.trim();
    const superEmail = configuredEmail || 'superadmin@jaymurlidhargroup.co.in';

    const existingSuperAdmin = await userRepo.findOne({
      where: { roleId: superAdminRole.id },
    });

    if (!existingSuperAdmin) {
      const emailTaken = await userRepo
        .createQueryBuilder('u')
        .where('LOWER(u.email) = LOWER(:email)', { email: superEmail })
        .getOne();
      if (!emailTaken) {
        const superPassword = configuredPassword || 'SuperAdmin@2026';
        const passwordHash = await bcrypt.hash(superPassword, 10);
        await userRepo.save(
          userRepo.create({
            universityId: rootUniversity.id,
            roleId: superAdminRole.id,
            accessScope: AccessScope.ALL_UNIVERSITY,
            permissions: normalizeUserPermissions(undefined, RoleCode.SUPER_ADMIN),
            employeeCode: 'JMG-SADM-001',
            fullName: 'Jay Murlidhar Group Super Admin',
            email: superEmail,
            passwordHash,
            designation: 'Platform SaaS Owner',
            isActive: true,
            isSuperAdmin: true,
          }),
        );
      }
      return;
    }

    // Sync SUPER_ADMIN login email/password if explicitly configured via env (e.g. founder Gmail)
    if (configuredEmail && existingSuperAdmin.email.toLowerCase() !== configuredEmail) {
      const conflict = await userRepo
        .createQueryBuilder('u')
        .where('LOWER(u.email) = LOWER(:email)', { email: configuredEmail })
        .andWhere('u.id != :id', { id: existingSuperAdmin.id })
        .getOne();
      if (!conflict) {
        existingSuperAdmin.email = configuredEmail;
        if (configuredPassword) {
          existingSuperAdmin.passwordHash = await bcrypt.hash(
            configuredPassword,
            10,
          );
        }
        await userRepo.save(existingSuperAdmin);
      }
    }
  }

  async resolveBySlug(slug: string): Promise<PublicTenantBranding> {
    const normalized = slug.trim().toLowerCase();
    if (!isValidTenantSlugFormat(normalized)) {
      throw new BadRequestException(
        `Invalid university portal slug '${normalized}'`,
      );
    }

    const university = await this.universityRepository.findOne({
      where: { slug: normalized },
    });

    if (!university) {
      throw new NotFoundException(`University portal '${normalized}' was not found`);
    }

    if (!university.isActive) {
      throw new ForbiddenException(
        `University portal '${university.name}' (${university.slug}) is currently suspended. Please contact platform administration.`,
      );
    }

    return toPublicBranding(university);
  }

  async listAllTenants(): Promise<SuperAdminTenantItem[]> {
    const [universities, userCounts, deptCounts, nsCounts] = await Promise.all([
      this.universityRepository.find({
        select: {
          id: true,
          slug: true,
          code: true,
          name: true,
          shortName: true,
          logoUrl: true,
          tagline: true,
          domain: true,
          address: true,
          allowSelfPasswordChange: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
        order: { id: 'ASC' },
      }),
      this.dataSource.query(
        `SELECT u.university_id AS universityId, COUNT(*) AS cnt
         FROM \`${TABLE_NAMES.USERS}\` u
         LEFT JOIN \`${TABLE_NAMES.ROLES}\` r ON r.id = u.role_id
         WHERE u.deleted_at IS NULL
           AND u.is_super_admin = 0
           AND (r.code IS NULL OR r.code != 'SUPER_ADMIN')
           AND UPPER(COALESCE(u.employee_code, '')) NOT LIKE 'JMG-SADM-%'
         GROUP BY u.university_id`,
      ) as Promise<Array<{ universityId: number; cnt: string | number }>>,
      this.dataSource.query(
        `SELECT university_id AS universityId, COUNT(*) AS cnt FROM \`${TABLE_NAMES.DEPARTMENTS}\` WHERE deleted_at IS NULL GROUP BY university_id`,
      ) as Promise<Array<{ universityId: number; cnt: string | number }>>,
      this.dataSource.query(
        `SELECT university_id AS universityId, COUNT(*) AS cnt FROM \`${TABLE_NAMES.NOTESHEETS}\` WHERE deleted_at IS NULL GROUP BY university_id`,
      ) as Promise<Array<{ universityId: number; cnt: string | number }>>,
    ]);

    if (universities.length === 0) return [];

    const userMap = new Map(
      userCounts.map((r) => [Number(r.universityId), Number(r.cnt)]),
    );
    const deptMap = new Map(
      deptCounts.map((r) => [Number(r.universityId), Number(r.cnt)]),
    );
    const nsMap = new Map(
      nsCounts.map((r) => [Number(r.universityId), Number(r.cnt)]),
    );

    return universities.map((u) => ({
      ...toPublicBranding(u),
      domain: u.domain ?? null,
      address: u.address ?? null,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      stats: {
        usersCount: userMap.get(u.id) ?? 0,
        departmentsCount: deptMap.get(u.id) ?? 0,
        notesheetsCount: nsMap.get(u.id) ?? 0,
      },
    }));
  }

  private async getTenantWithStats(id: number): Promise<SuperAdminTenantItem> {
    const [u, userRows, deptRows, nsRows] = await Promise.all([
      this.universityRepository.findOne({
        where: { id },
        select: {
          id: true,
          slug: true,
          code: true,
          name: true,
          shortName: true,
          logoUrl: true,
          tagline: true,
          domain: true,
          address: true,
          allowSelfPasswordChange: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.dataSource.query(
        `SELECT COUNT(*) AS cnt
         FROM \`${TABLE_NAMES.USERS}\` u
         LEFT JOIN \`${TABLE_NAMES.ROLES}\` r ON r.id = u.role_id
         WHERE u.university_id = ?
           AND u.deleted_at IS NULL
           AND u.is_super_admin = 0
           AND (r.code IS NULL OR r.code != 'SUPER_ADMIN')
           AND UPPER(COALESCE(u.employee_code, '')) NOT LIKE 'JMG-SADM-%'`,
        [id],
      ) as Promise<Array<{ cnt: string | number }>>,
      this.dataSource.query(
        `SELECT COUNT(*) AS cnt FROM \`${TABLE_NAMES.DEPARTMENTS}\` WHERE university_id = ? AND deleted_at IS NULL`,
        [id],
      ) as Promise<Array<{ cnt: string | number }>>,
      this.dataSource.query(
        `SELECT COUNT(*) AS cnt FROM \`${TABLE_NAMES.NOTESHEETS}\` WHERE university_id = ? AND deleted_at IS NULL`,
        [id],
      ) as Promise<Array<{ cnt: string | number }>>,
    ]);

    if (!u) {
      throw new NotFoundException(`University #${id} not found`);
    }

    return {
      ...toPublicBranding(u),
      domain: u.domain ?? null,
      address: u.address ?? null,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      stats: {
        usersCount: Number(userRows[0]?.cnt ?? 0),
        departmentsCount: Number(deptRows[0]?.cnt ?? 0),
        notesheetsCount: Number(nsRows[0]?.cnt ?? 0),
      },
    };
  }

  async createTenant(
    dto: CreateUniversityTenantDto,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<SuperAdminTenantItem> {
    const slug = normalizeTenantSlugInput(dto.slug);
    const code = normalizeUniversityCodeInput(dto.code);
    const adminEmail = dto.adminEmail.trim().toLowerCase();

    if (!isValidTenantSlugFormat(slug) || isReservedTenantSlug(slug)) {
      throw new BadRequestException(
        `Subdomain slug '${slug}' is invalid or reserved (use lowercase letters, numbers, or hyphens)`,
      );
    }

    const [existingSlug, existingCode, existingAdminUser] = await Promise.all([
      this.universityRepository.findOne({ where: { slug } }),
      this.universityRepository.findOne({ where: { code } }),
      this.dataSource
        .getRepository(User)
        .createQueryBuilder('u')
        .where('LOWER(u.email) = LOWER(:email)', { email: adminEmail })
        .getOne(),
    ]);

    if (existingSlug) {
      throw new ConflictException(`Subdomain slug '${slug}' is already in use`);
    }
    if (existingCode) {
      throw new ConflictException(`University code '${code}' already exists`);
    }
    if (existingAdminUser) {
      throw new ConflictException(
        `Admin email '${adminEmail}' is already registered in ERP`,
      );
    }

    const passwordHash = await bcrypt.hash(dto.adminPassword, 10);

    const createdOutcome = await this.dataSource.transaction(async (manager) => {
      const uniRepo = manager.getRepository(University);
      const roleRepo = manager.getRepository(Role);
      const deptRepo = manager.getRepository(Department);
      const userRepo = manager.getRepository(User);

      const university = await uniRepo.save(
        uniRepo.create({
          slug,
          code,
          name: dto.name.trim(),
          shortName: dto.shortName?.trim() || null,
          logoUrl: dto.logoUrl?.trim() || null,
          tagline: dto.tagline?.trim() || null,
          domain: dto.domain?.trim() || null,
          address: dto.address?.trim() || null,
          allowSelfPasswordChange: dto.allowSelfPasswordChange ?? true,
          isActive: true,
        }),
      );

      let adminRole: Role | null = null;
      for (const def of ROLE_DEFINITIONS) {
        if (def.code === RoleCode.SUPER_ADMIN) {
          continue;
        }
        const savedRole = await roleRepo.save(
          roleRepo.create({
            universityId: university.id,
            code: def.code,
            name: def.name,
            description: def.description,
            hierarchyLevel: def.hierarchyLevel,
            isSystem: def.isSystem,
          }),
        );
        if (def.code === RoleCode.ADMIN) {
          adminRole = savedRole;
        }
      }

      if (!adminRole) {
        throw new Error('Failed to provision ADMIN role for university');
      }

      const defaultDept = await deptRepo.save(
        deptRepo.create({
          universityId: university.id,
          code: dto.defaultDepartmentCode?.trim().toUpperCase() || 'GEN_ADMIN',
          name: dto.defaultDepartmentName?.trim() || 'General Administration',
          type: DepartmentType.OFFICE,
          parentId: null,
          isActive: true,
          allowDirectRegistrar: false,
        }),
      );

      const adminUser = await userRepo.save(
        userRepo.create({
          universityId: university.id,
          roleId: adminRole.id,
          instituteId: null,
          departmentId: defaultDept.id,
          officeId: defaultDept.id,
          accessScope: AccessScope.ALL_UNIVERSITY,
          permissions: normalizeUserPermissions(undefined, RoleCode.ADMIN),
          assignmentEffectiveFrom: new Date(),
          canViewPriorHistory: false,
          canRouteDirectRegistrar: false,
          employeeCode: dto.adminEmployeeCode?.trim() || `${code}-ADM-001`,
          fullName: dto.adminFullName.trim(),
          email: adminEmail,
          passwordHash,
          designation: 'University ERP Administrator',
          isActive: true,
          isSuperAdmin: false,
        }),
      );

      await this.auditService.log(
        {
          universityId: university.id,
          userId: actor.userId,
          action: AuditAction.CREATE,
          tableName: TABLE_NAMES.USERS,
          recordId: adminUser.id,
          newValues: {
            event: 'PASSWORD_CREATED',
            actionType: 'USER_CREATED',
            targetUserId: adminUser.id,
            targetUserName: adminUser.fullName,
            targetUserEmail: adminUser.email,
            targetRoleCode: RoleCode.ADMIN,
            changedByUserId: actor.userId,
            changedByName: actor.fullName,
            changedByRole: actor.role,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      await this.auditService.log(
        {
          universityId: actor.universityId,
          userId: actor.userId,
          action: AuditAction.CREATE,
          tableName: TABLE_NAMES.UNIVERSITIES,
          recordId: university.id,
          newValues: {
            tenantId: university.id,
            slug: university.slug,
            code: university.code,
            name: university.name,
            defaultDepartmentId: defaultDept.id,
            defaultDepartmentCode: defaultDept.code,
            initialAdminUserId: adminUser.id,
            initialAdminEmail: adminUser.email,
            allowSelfPasswordChange: Boolean(university.allowSelfPasswordChange),
            actorRole: actor.role,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return {
        universityId: university.id,
        adminCredential: {
          university: `${university.name} (${university.code})`,
          name: adminUser.fullName,
          email: adminUser.email,
          role: RoleCode.ADMIN,
          department: defaultDept.name,
          portalUrl: buildTenantPortalLoginUrl(university.slug),
          temporaryPassword: dto.adminPassword,
        } satisfies OneTimeCredentialExportItem,
      };
    });

    const createdId = createdOutcome.universityId;

    let provisioning: TenantDomainProvisioningResult | undefined;
    try {
      provisioning =
        await this.domainProvisioningService.provisionTenantSubdomain(slug);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Provisioning skipped';
      this.logger.warn(`Non-blocking subdomain provisioning warning for ${slug}: ${msg}`);
      provisioning = {
        status: 'manual_required',
        domain: `${slug}.erp.jaymurlidhargroup.co.in`,
        cnameRecord: `${slug}.erp`,
        cnameTarget: '64c414af53021f3f.vercel-dns-017.com',
        summary: `Manual DNS/Vercel setup required (${msg})`,
        cloudflare: {
          status: 'failed',
          recordName: `${slug}.erp`,
          target: '64c414af53021f3f.vercel-dns-017.com',
          message: msg,
        },
        vercel: {
          status: 'failed',
          domain: `${slug}.erp.jaymurlidhargroup.co.in`,
          message: msg,
        },
      };
    }

    const match = await this.getTenantWithStats(createdId);
    return {
      ...match,
      provisioning,
      adminCredential: createdOutcome.adminCredential,
    };
  }

  async updateTenant(
    id: number,
    dto: UpdateUniversityTenantDto,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<SuperAdminTenantItem> {
    const existing = await this.universityRepository.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`University #${id} not found`);
    }

    const requestedIsActive =
      dto.isActive !== undefined
        ? Boolean(dto.isActive)
        : dto.status !== undefined
          ? dto.status === 'ACTIVE'
          : undefined;

    if (dto.slug !== undefined) {
      const nextSlug = normalizeTenantSlugInput(dto.slug);
      if (!isValidTenantSlugFormat(nextSlug) || isReservedTenantSlug(nextSlug)) {
        throw new BadRequestException(
          `Subdomain slug '${nextSlug}' is invalid or reserved`,
        );
      }
      if (nextSlug !== existing.slug) {
        if (existing.slug === 'ssiu') {
          throw new BadRequestException(
            'The primary root university slug (ssiu) cannot be renamed',
          );
        }
        const dup = await this.universityRepository.findOne({
          where: { slug: nextSlug },
        });
        if (dup && dup.id !== existing.id) {
          throw new ConflictException(
            `Subdomain slug '${nextSlug}' is already in use`,
          );
        }
        existing.slug = nextSlug;
      }
    }

    if (dto.code !== undefined) {
      const nextCode = normalizeUniversityCodeInput(dto.code);
      if (nextCode.length < 2) {
        throw new BadRequestException(
          'University code must contain at least 2 alphanumeric characters',
        );
      }
      if (nextCode !== existing.code) {
        const dupCode = await this.universityRepository.findOne({
          where: { code: nextCode },
        });
        if (dupCode && dupCode.id !== existing.id) {
          throw new ConflictException(
            `University code '${nextCode}' is already in use`,
          );
        }
        existing.code = nextCode;
      }
    }

    const oldValues = {
      slug: existing.slug,
      code: existing.code,
      name: existing.name,
      shortName: existing.shortName,
      logoUrl: existing.logoUrl,
      tagline: existing.tagline,
      allowSelfPasswordChange: Boolean(existing.allowSelfPasswordChange ?? true),
      isActive: existing.isActive,
    };

    if (dto.name !== undefined) existing.name = dto.name.trim();
    if (dto.shortName !== undefined) existing.shortName = dto.shortName;
    if (dto.logoUrl !== undefined) existing.logoUrl = dto.logoUrl;
    if (dto.tagline !== undefined) existing.tagline = dto.tagline;
    if (dto.domain !== undefined) existing.domain = dto.domain;
    if (dto.address !== undefined) existing.address = dto.address;
    if (dto.allowSelfPasswordChange !== undefined) {
      existing.allowSelfPasswordChange = dto.allowSelfPasswordChange;
    }
    if (requestedIsActive !== undefined) {
      existing.isActive = requestedIsActive;
    }

    await this.universityRepository.save(existing);

    const policyChanged =
      dto.allowSelfPasswordChange !== undefined &&
      Boolean(dto.allowSelfPasswordChange) !== oldValues.allowSelfPasswordChange;
    const statusChanged =
      requestedIsActive !== undefined &&
      Boolean(requestedIsActive) !== Boolean(oldValues.isActive);

    await this.auditService.log({
      universityId: existing.id,
      userId: actor.userId,
      action: AuditAction.UPDATE,
      tableName: TABLE_NAMES.UNIVERSITIES,
      recordId: existing.id,
      oldValues,
      newValues: {
        ...(statusChanged
          ? {
              event: existing.isActive ? 'TENANT_ACTIVATED' : 'TENANT_SUSPENDED',
              actionType: 'TENANT_STATUS_CHANGE',
              status: existing.isActive ? 'ACTIVE' : 'SUSPENDED',
              targetUserId: actor.userId,
              targetUserName: `${existing.name} (${existing.code})`,
              targetUserEmail: `${existing.slug}.erp.jaymurlidhargroup.co.in`,
              changedByUserId: actor.userId,
              changedByName: actor.fullName,
              changedByRole: actor.role,
            }
          : {}),
        ...(policyChanged
          ? {
              event: 'SELF_PASSWORD_POLICY_UPDATED',
              actionType: 'POLICY_CHANGE',
              targetUserId: actor.userId,
              targetUserName: `${existing.name} (${existing.code})`,
              targetUserEmail: `${existing.slug}.erp.jaymurlidhargroup.co.in`,
              changedByUserId: actor.userId,
              changedByName: actor.fullName,
              changedByRole: actor.role,
            }
          : {}),
        slug: existing.slug,
        code: existing.code,
        name: existing.name,
        shortName: existing.shortName,
        logoUrl: existing.logoUrl,
        tagline: existing.tagline,
        allowSelfPasswordChange: Boolean(existing.allowSelfPasswordChange),
        isActive: existing.isActive,
      },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return this.getTenantWithStats(existing.id);
  }

  async updatePasswordPolicy(
    tenantId: number,
    dto: UpdateTenantPasswordPolicyDto,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<SuperAdminTenantItem> {
    return this.updateTenant(
      tenantId,
      { allowSelfPasswordChange: dto.allowSelfPasswordChange },
      actor,
      meta,
    );
  }

  async retryDomainProvisioning(
    id: number,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<TenantDomainProvisioningResult> {
    const existing = await this.universityRepository.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`University #${id} not found`);
    }

    const result =
      await this.domainProvisioningService.provisionTenantSubdomain(
        existing.slug,
      );

    await this.auditService
      .log({
        universityId: actor.universityId,
        userId: actor.userId,
        action: AuditAction.UPDATE,
        tableName: TABLE_NAMES.UNIVERSITIES,
        recordId: existing.id,
        newValues: {
          event: 'RETRY_DOMAIN_PROVISIONING',
          slug: existing.slug,
          status: result.status,
          cloudflareStatus: result.cloudflare.status,
          vercelStatus: result.vercel.status,
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
      })
      .catch((err: unknown) => {
        this.logger.warn(
          `Non-fatal audit log warning on domain retry for #${id}: ${err instanceof Error ? err.message : String(err)}`,
        );
      });

    return result;
  }

  async listTenantUsers(
    tenantId: number,
  ): Promise<SuperAdminTenantUsersResponse> {
    const university = await this.universityRepository.findOne({
      where: { id: tenantId },
    });
    if (!university) {
      throw new NotFoundException(`University #${tenantId} not found`);
    }

    const userRepo = this.dataSource.getRepository(User);
    const rows = await userRepo
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .leftJoinAndSelect('user.institute', 'institute')
      .leftJoinAndSelect('user.department', 'department')
      .leftJoinAndSelect('user.office', 'office')
      .where('user.universityId = :tenantId', { tenantId })
      .andWhere('user.isSuperAdmin = :isSuperAdmin', { isSuperAdmin: false })
      .andWhere('(role.code IS NULL OR role.code != :excludedSuperAdminRole)', {
        excludedSuperAdminRole: RoleCode.SUPER_ADMIN,
      })
      .andWhere(
        "UPPER(COALESCE(user.employee_code, '')) NOT LIKE 'JMG-SADM-%'",
      )
      .select([
        'user.id',
        'user.universityId',
        'user.fullName',
        'user.email',
        'user.employeeCode',
        'user.enrollmentNo',
        'user.designation',
        'user.isActive',
        'user.lastLoginAt',
        'user.createdAt',
        'role.id',
        'role.code',
        'role.name',
        'institute.id',
        'institute.code',
        'institute.name',
        'department.id',
        'department.code',
        'department.name',
        'office.id',
        'office.code',
        'office.name',
      ])
      .orderBy('user.isActive', 'DESC')
      .addOrderBy('user.fullName', 'ASC')
      .getMany();

    const users: SuperAdminTenantUserItem[] = rows.map((u) => ({
      id: u.id,
      universityId: u.universityId,
      fullName: u.fullName,
      email: u.email,
      employeeCode: u.employeeCode ?? null,
      enrollmentNo: u.enrollmentNo ?? null,
      designation: u.designation ?? null,
      isActive: Boolean(u.isActive),
      lastLoginAt: u.lastLoginAt ?? null,
      createdAt: u.createdAt,
      role: u.role
        ? {
            id: u.role.id,
            code: u.role.code,
            name: u.role.name,
          }
        : null,
      institute: u.institute
        ? { id: u.institute.id, code: u.institute.code, name: u.institute.name }
        : null,
      department: u.department
        ? { id: u.department.id, code: u.department.code, name: u.department.name }
        : null,
      office: u.office
        ? { id: u.office.id, code: u.office.code, name: u.office.name }
        : null,
    }));

    return {
      tenant: toPublicBranding(university),
      totalCount: users.length,
      activeCount: users.filter((u) => u.isActive).length,
      users,
    };
  }

  async resetTenantUserPassword(
    tenantId: number,
    userId: number,
    dto: ResetTenantUserPasswordDto,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<ResetTenantUserPasswordResponse> {
    const university = await this.universityRepository.findOne({
      where: { id: tenantId },
    });
    if (!university) {
      throw new NotFoundException(`University #${tenantId} not found`);
    }

    const userRepo = this.dataSource.getRepository(User);
    const target = await userRepo.findOne({
      where: { id: userId, universityId: tenantId },
      relations: { role: true, institute: true, department: true, office: true },
    });
    if (!target) {
      throw new NotFoundException(
        `User #${userId} was not found in university '${university.code}'`,
      );
    }

    if (target.role?.code === RoleCode.SUPER_ADMIN || target.isSuperAdmin) {
      throw new ForbiddenException(
        'Platform Super Admin passwords cannot be reset from a tenant directory',
      );
    }

    const shouldGenerate =
      dto.autoGeneratePassword === true || !dto.newPassword?.trim();
    const rawPassword = shouldGenerate
      ? generateStrongTemporaryPassword(12)
      : (dto.newPassword ?? '');

    if (rawPassword.trim().length < 8) {
      throw new BadRequestException(
        'New password must contain at least 8 non-whitespace characters',
      );
    }

    const passwordHash = await bcrypt.hash(rawPassword, 10);
    await userRepo.update(
      { id: target.id, universityId: tenantId },
      { passwordHash },
    );

    await this.auditService
      .log({
        universityId: tenantId,
        userId: actor.userId,
        action: AuditAction.UPDATE,
        tableName: TABLE_NAMES.USERS,
        recordId: target.id,
        newValues: {
          event: 'SUPER_ADMIN_PASSWORD_RESET',
          actionType: 'SUPER_ADMIN_RESET',
          targetUserId: target.id,
          targetUserName: target.fullName,
          targetUserEmail: target.email,
          targetRoleCode: target.role?.code ?? null,
          changedByUserId: actor.userId,
          changedByName: actor.fullName,
          changedByRole: actor.role,
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
      })
      .catch((err: unknown) => {
        this.logger.warn(
          `Non-fatal audit log warning on password reset for user #${userId}: ${err instanceof Error ? err.message : String(err)}`,
        );
      });

    const deptLabel =
      [
        target.institute?.name ?? target.institute?.code,
        target.department?.name ?? target.department?.code,
        target.office?.name ?? target.office?.code,
      ]
        .filter(Boolean)
        .join(' / ') || 'University-wide';

    return {
      ok: true,
      userId: target.id,
      universityId: tenantId,
      email: target.email,
      fullName: target.fullName,
      message: `Password updated securely for ${target.fullName} (${target.email})`,
      credential: {
        university: `${university.name} (${university.code})`,
        name: target.fullName,
        email: target.email,
        role: target.role?.name ?? target.role?.code ?? 'User',
        department: deptLabel,
        portalUrl: buildTenantPortalLoginUrl(university.slug),
        temporaryPassword: rawPassword,
      },
    };
  }

  async getTenantRolesAndUnits(
    tenantId: number,
  ): Promise<TenantRolesAndUnitsResponse> {
    const university = await this.universityRepository.findOne({
      where: { id: tenantId },
    });
    if (!university) {
      throw new NotFoundException(`University #${tenantId} not found`);
    }

    const [roles, orgUnits] = await Promise.all([
      this.dataSource.getRepository(Role).find({
        where: { universityId: tenantId },
        order: { hierarchyLevel: 'ASC', id: 'ASC' },
      }),
      this.dataSource.getRepository(Department).find({
        where: { universityId: tenantId, isActive: true },
        order: { type: 'ASC', name: 'ASC' },
      }),
    ]);

    return {
      tenant: toPublicBranding(university),
      roles: roles
        .filter((r) => r.code !== RoleCode.SUPER_ADMIN)
        .map((r) => ({
          id: r.id,
          code: r.code,
          name: r.name,
          hierarchyLevel: r.hierarchyLevel,
        })),
      orgUnits: orgUnits.map((d) => ({
        id: d.id,
        code: d.code,
        name: d.name,
        type: d.type,
        parentId: d.parentId ?? null,
        isActive: Boolean(d.isActive),
      })),
    };
  }

  async createTenantUser(
    tenantId: number,
    dto: CreateTenantUserDto,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<CreateTenantUserResponse> {
    const university = await this.universityRepository.findOne({
      where: { id: tenantId },
    });
    if (!university) {
      throw new NotFoundException(`University #${tenantId} not found`);
    }

    const roleRepo = this.dataSource.getRepository(Role);
    const deptRepo = this.dataSource.getRepository(Department);
    const userRepo = this.dataSource.getRepository(User);

    const role = dto.roleId
      ? await roleRepo.findOne({
          where: { id: dto.roleId, universityId: tenantId },
        })
      : dto.roleCode
        ? await roleRepo.findOne({
            where: {
              code: dto.roleCode.trim().toUpperCase() as RoleCode,
              universityId: tenantId,
            },
          })
        : null;

    if (!role || role.code === RoleCode.SUPER_ADMIN) {
      throw new BadRequestException(
        'A valid university role (roleId or roleCode) is required',
      );
    }

    const email = dto.email.trim().toLowerCase();
    const existingEmail = await userRepo.findOne({
      where: { universityId: tenantId, email },
    });
    if (existingEmail) {
      throw new ConflictException(
        `A user with email '${email}' already exists in ${university.code}`,
      );
    }

    const employeeCode = dto.employeeCode?.trim() || null;
    if (employeeCode) {
      const existingCode = await userRepo.findOne({
        where: { universityId: tenantId, employeeCode },
      });
      if (existingCode) {
        throw new ConflictException(
          `Employee code '${employeeCode}' is already assigned in ${university.code}`,
        );
      }
    }

    const allUnits = await deptRepo.find({
      where: { universityId: tenantId, isActive: true },
    });
    const unitById = new Map(allUnits.map((u) => [u.id, u]));
    const unitByCode = new Map(allUnits.map((u) => [u.code.toUpperCase(), u]));

    const institute = dto.instituteId
      ? unitById.get(dto.instituteId) ?? null
      : dto.instituteCode
        ? unitByCode.get(dto.instituteCode.trim().toUpperCase()) ?? null
        : null;
    const department = dto.departmentId
      ? unitById.get(dto.departmentId) ?? null
      : dto.departmentCode
        ? unitByCode.get(dto.departmentCode.trim().toUpperCase()) ?? null
        : null;
    const office = dto.officeId
      ? unitById.get(dto.officeId) ?? null
      : dto.officeCode
        ? unitByCode.get(dto.officeCode.trim().toUpperCase()) ?? null
        : null;

    const effectiveInstituteId =
      institute?.id ??
      (department?.type === DepartmentType.INSTITUTE
        ? department.id
        : department?.parentId ?? null);

    const accessScope =
      dto.accessScope ?? getDefaultAccessScopeForRole(role.code);
    const shouldGenerate =
      dto.autoGeneratePassword === true || !dto.password?.trim();
    const temporaryPassword = shouldGenerate
      ? generateStrongTemporaryPassword(12)
      : dto.password!.trim();
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);
    const now = new Date();

    const savedId = await this.dataSource.transaction(async (manager) => {
      const txUsers = manager.getRepository(User);
      const saved = await txUsers.save(
        txUsers.create({
          universityId: tenantId,
          roleId: role.id,
          instituteId: effectiveInstituteId,
          departmentId: department?.id ?? null,
          officeId: office?.id ?? null,
          accessScope,
          permissions: normalizeUserPermissions(undefined, role.code),
          assignmentEffectiveFrom: now,
          canViewPriorHistory: false,
          canRouteDirectRegistrar: false,
          employeeCode,
          enrollmentNo: dto.enrollmentNo?.trim().toUpperCase() || null,
          fullName: dto.fullName.trim(),
          email,
          passwordHash,
          designation: dto.designation?.trim() || null,
          phone: dto.phone?.trim() || null,
          mobileNumber: dto.phone?.trim() || null,
          isActive: dto.isActive ?? true,
          isSuperAdmin: false,
        }),
      );

      await manager.getRepository(UserAssignmentHistory).save(
        manager.getRepository(UserAssignmentHistory).create({
          universityId: tenantId,
          userId: saved.id,
          changedBy: null,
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
          universityId: tenantId,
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
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return saved.id;
    });

    const loaded = await userRepo.findOne({
      where: { id: savedId, universityId: tenantId },
      relations: { role: true, institute: true, department: true, office: true },
    });
    if (!loaded) {
      throw new NotFoundException(`Created user #${savedId} not found`);
    }

    const deptLabel =
      [
        loaded.institute?.name ?? loaded.institute?.code,
        loaded.department?.name ?? loaded.department?.code,
        loaded.office?.name ?? loaded.office?.code,
      ]
        .filter(Boolean)
        .join(' / ') || 'University-wide';

    return {
      user: {
        id: loaded.id,
        universityId: loaded.universityId,
        fullName: loaded.fullName,
        email: loaded.email,
        employeeCode: loaded.employeeCode ?? null,
        enrollmentNo: loaded.enrollmentNo ?? null,
        designation: loaded.designation ?? null,
        isActive: Boolean(loaded.isActive),
        lastLoginAt: loaded.lastLoginAt ?? null,
        createdAt: loaded.createdAt,
        role: loaded.role
          ? { id: loaded.role.id, code: loaded.role.code, name: loaded.role.name }
          : null,
        institute: loaded.institute
          ? {
              id: loaded.institute.id,
              code: loaded.institute.code,
              name: loaded.institute.name,
            }
          : null,
        department: loaded.department
          ? {
              id: loaded.department.id,
              code: loaded.department.code,
              name: loaded.department.name,
            }
          : null,
        office: loaded.office
          ? {
              id: loaded.office.id,
              code: loaded.office.code,
              name: loaded.office.name,
            }
          : null,
      },
      credential: {
        university: `${university.name} (${university.code})`,
        name: loaded.fullName,
        email: loaded.email,
        role: loaded.role?.name ?? loaded.role?.code ?? 'User',
        department: deptLabel,
        portalUrl: buildTenantPortalLoginUrl(university.slug),
        temporaryPassword,
      },
    };
  }

  async bulkCreateTenantUsers(
    tenantId: number,
    rows: CreateTenantUserDto[],
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<BulkCreateTenantUsersResponse> {
    const university = await this.universityRepository.findOne({
      where: { id: tenantId },
    });
    if (!university) {
      throw new NotFoundException(`University #${tenantId} not found`);
    }

    const createdCredentials: OneTimeCredentialExportItem[] = [];
    const skipped: Array<{ rowNumber: number; email: string; reason: string }> =
      [];
    const errors: Array<{ rowNumber: number; email: string; reason: string }> =
      [];

    for (let idx = 0; idx < rows.length; idx += 1) {
      const row = rows[idx];
      const rowNumber = idx + 1;
      const email = (row.email ?? '').trim().toLowerCase();
      if (!row.fullName?.trim() || !email) {
        errors.push({
          rowNumber,
          email: email || '—',
          reason: 'fullName and email are required',
        });
        continue;
      }

      try {
        const res = await this.createTenantUser(
          tenantId,
          { ...row, autoGeneratePassword: !row.password?.trim() },
          actor,
          meta,
        );
        createdCredentials.push(res.credential);
      } catch (err) {
        if (err instanceof ConflictException) {
          skipped.push({
            rowNumber,
            email,
            reason: err.message,
          });
        } else {
          errors.push({
            rowNumber,
            email,
            reason: err instanceof Error ? err.message : 'Unable to create user',
          });
        }
      }
    }

    return {
      totalRows: rows.length,
      createdCount: createdCredentials.length,
      skippedCount: skipped.length,
      errorCount: errors.length,
      createdCredentials,
      skipped,
      errors,
    };
  }

  async bulkImportTenantUsersCsv(
    tenantId: number,
    buffer: Buffer,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<BulkCreateTenantUsersResponse> {
    const parsed = parseStaffUserImportCsv(buffer);
    if (parsed.length === 0) {
      throw new BadRequestException(
        'CSV file does not contain any user rows (expected headers: full_name, email, role_code)',
      );
    }

    const dtos: CreateTenantUserDto[] = parsed.map((r) => ({
      fullName: r.fullName,
      email: r.email,
      roleCode: r.roleCode || 'FACULTY',
      employeeCode: r.employeeCode ?? null,
      instituteCode: r.instituteCode ?? null,
      departmentCode: r.departmentCode ?? null,
      officeCode: r.officeCode ?? null,
      designation: r.designation ?? null,
      phone: r.phone ?? null,
      password: r.password,
      autoGeneratePassword: !r.password?.trim(),
      isActive: true,
    }));

    return this.bulkCreateTenantUsers(tenantId, dtos, actor, meta);
  }

  async impersonateTenantAdmin(
    tenantId: number,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<ImpersonateTenantAdminResponse> {
    const university = await this.universityRepository.findOne({
      where: { id: tenantId },
    });
    if (!university) {
      throw new NotFoundException(`University #${tenantId} not found`);
    }
    if (!university.isActive) {
      throw new ForbiddenException(
        `Cannot open admin session for suspended university '${university.name}'. Activate the portal first.`,
      );
    }

    const userRepo = this.dataSource.getRepository(User);
    const targetAdmin = await userRepo
      .createQueryBuilder('user')
      .innerJoinAndSelect('user.role', 'role')
      .where('user.universityId = :tenantId', { tenantId })
      .andWhere('role.code = :adminRole', { adminRole: RoleCode.ADMIN })
      .andWhere('user.isSuperAdmin = :isSuperAdmin', { isSuperAdmin: false })
      .andWhere('user.isActive = :isActive', { isActive: true })
      .orderBy('user.id', 'ASC')
      .getOne();

    if (!targetAdmin) {
      throw new NotFoundException(
        `No active University Admin (ADMIN) account found for '${university.name}'. Create an ADMIN user in this university directory first.`,
      );
    }

    const expiresInSeconds = 1800;
    const payload: JwtPayload = {
      sub: targetAdmin.id,
      role: RoleCode.ADMIN,
      universityId: university.id,
      tenantId: university.id,
      departmentId: targetAdmin.departmentId ?? null,
      email: targetAdmin.email,
      impersonatedBy: actor.userId,
      impersonatedByEmail: actor.email,
      impersonatedByName: actor.fullName,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      expiresIn: expiresInSeconds,
    });

    await this.auditService
      .log({
        universityId: university.id,
        userId: actor.userId,
        action: AuditAction.LOGIN,
        tableName: TABLE_NAMES.USERS,
        recordId: targetAdmin.id,
        newValues: {
          event: 'SUPER_ADMIN_IMPERSONATION',
          actionType: 'IMPERSONATION',
          platformInternal: true,
          impersonatedBy: actor.userId,
          impersonatedByEmail: actor.email,
          targetUserId: targetAdmin.id,
          targetUserName: targetAdmin.fullName,
          targetUserEmail: targetAdmin.email,
          targetRoleCode: RoleCode.ADMIN,
          changedByUserId: actor.userId,
          changedByName: actor.fullName,
          changedByRole: actor.role,
          expiresInSeconds,
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
      })
      .catch((err: unknown) => {
        this.logger.warn(
          `Non-fatal audit log warning on impersonation for tenant #${tenantId}: ${err instanceof Error ? err.message : String(err)}`,
        );
      });

    return {
      accessToken,
      expiresInSeconds,
      tenantSlug: university.slug,
      universityName: university.name,
      portalUrl: buildTenantPortalLoginUrl(university.slug).replace(/\/login$/, ''),
      impersonatedBy: actor.userId,
      targetAdmin: {
        id: targetAdmin.id,
        fullName: targetAdmin.fullName,
        email: targetAdmin.email,
      },
    };
  }

  async listSecurityLogs(
    query: ListSecurityLogsQueryDto,
  ): Promise<SuperAdminSecurityLogsResponse> {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 30)));

    const auditRepo = this.dataSource.getRepository(AuditLog);
    const qb = auditRepo
      .createQueryBuilder('audit')
      .leftJoinAndSelect('audit.university', 'university')
      .leftJoinAndSelect('audit.actorUser', 'actor')
      .leftJoinAndSelect('actor.role', 'actorRole')
      .where('audit.entityName IN (:...entities)', {
        entities: [TABLE_NAMES.USERS, TABLE_NAMES.UNIVERSITIES],
      })
      .andWhere('audit.action IN (:...actions)', {
        actions: [AuditAction.CREATE, AuditAction.UPDATE, AuditAction.LOGIN],
      })
      .orderBy('audit.createdAt', 'DESC')
      .take(500);

    if (query.universityId) {
      qb.andWhere('audit.universityId = :universityId', {
        universityId: query.universityId,
      });
    }

    const rawLogs = await qb.getMany();
    const mapped: SuperAdminSecurityLogItem[] = [];

    for (const log of rawLogs) {
      const nv = (log.newValues ?? {}) as Record<string, unknown>;
      const rawEvent = typeof nv.event === 'string' ? nv.event : '';
      const rawActionType =
        typeof nv.actionType === 'string' ? nv.actionType : '';
      const isPasswordResetFlag = nv.passwordReset === true;
      const isCreateUser =
        log.entityName === TABLE_NAMES.USERS &&
        log.action === AuditAction.CREATE &&
        (Boolean(nv.email) || rawEvent === 'PASSWORD_CREATED');
      const isStudentBulkCreate =
        log.entityName === TABLE_NAMES.USERS &&
        log.action === AuditAction.CREATE &&
        nv.bulkStudentImport === true;

      let resolvedActionType = rawActionType;
      let resolvedEvent = rawEvent;

      if (!resolvedActionType) {
        if (nv.impersonatedBy) {
          resolvedActionType = 'IMPERSONATION';
          resolvedEvent = resolvedEvent || 'SUPER_ADMIN_IMPERSONATION';
        } else if (isPasswordResetFlag || nv.actionDetail === 'STUDENT_PASSWORD_RESET') {
          resolvedActionType = 'ADMIN_RESET';
          resolvedEvent = resolvedEvent || 'ADMIN_PASSWORD_RESET';
        } else if (isStudentBulkCreate) {
          resolvedActionType = 'BULK_USER_CREATED';
          resolvedEvent = resolvedEvent || 'BULK_PASSWORD_CREATED';
        } else if (isCreateUser) {
          resolvedActionType = 'USER_CREATED';
          resolvedEvent = resolvedEvent || 'PASSWORD_CREATED';
        }
      }

      if (!resolvedActionType) {
        continue;
      }

      if (query.actionType && resolvedActionType !== query.actionType) {
        continue;
      }

      const targetUserId =
        typeof nv.targetUserId === 'number'
          ? nv.targetUserId
          : Number(log.entityId) || null;
      const targetUserName =
        (typeof nv.targetUserName === 'string' && nv.targetUserName) ||
        (typeof nv.fullName === 'string' && nv.fullName) ||
        null;
      const targetUserEmail =
        (typeof nv.targetUserEmail === 'string' && nv.targetUserEmail) ||
        (typeof nv.email === 'string' && nv.email) ||
        null;
      const targetRoleCode =
        (typeof nv.targetRoleCode === 'string' && nv.targetRoleCode) ||
        (typeof nv.roleCode === 'string' && nv.roleCode) ||
        null;
      const impersonatedBy =
        typeof nv.impersonatedBy === 'number' ? nv.impersonatedBy : null;
      const changedByUserId =
        impersonatedBy ??
        (typeof nv.changedByUserId === 'number' ? nv.changedByUserId : null) ??
        log.actorUserId ??
        null;
      const changedByName =
        (impersonatedBy &&
          typeof nv.impersonatedByName === 'string' &&
          nv.impersonatedByName) ||
        (typeof nv.changedByName === 'string' && nv.changedByName) ||
        log.actorUser?.fullName ||
        null;
      const changedByEmail =
        (typeof nv.impersonatedByEmail === 'string' && nv.impersonatedByEmail) ||
        log.actorUser?.email ||
        null;
      const changedByRole =
        (impersonatedBy ? RoleCode.SUPER_ADMIN : null) ||
        (typeof nv.changedByRole === 'string' && nv.changedByRole) ||
        (typeof nv.actorRole === 'string' && nv.actorRole) ||
        log.actorUser?.role?.code ||
        null;

      let summary = resolvedEvent;
      if (resolvedActionType === 'USER_CREATED') {
        summary = `Created account & initial password for ${targetUserName || targetUserEmail || 'user'}`;
      } else if (resolvedActionType === 'BULK_USER_CREATED') {
        const count =
          typeof nv.createdCount === 'number' ? nv.createdCount : 0;
        summary = `Bulk user creation (${count} account${count === 1 ? '' : 's'}) with generated credentials`;
      } else if (resolvedActionType === 'SELF_CHANGE') {
        summary = `${targetUserName || targetUserEmail || 'User'} changed their own password`;
      } else if (resolvedActionType === 'ADMIN_RESET') {
        summary = `University Admin reset password for ${targetUserName || targetUserEmail || 'user'}`;
      } else if (resolvedActionType === 'SUPER_ADMIN_RESET') {
        summary = `Super Admin reset password for ${targetUserName || targetUserEmail || 'user'}`;
      } else if (resolvedActionType === 'IMPERSONATION') {
        summary = `Super Admin opened University Admin session for ${targetUserEmail || 'admin'}`;
      } else if (resolvedActionType === 'POLICY_CHANGE') {
        const nextAllowed = Boolean(nv.allowSelfPasswordChange);
        summary = `Self password change ${nextAllowed ? 'enabled' : 'disabled'} for ${log.university?.code ?? 'university'}`;
      } else if (resolvedActionType === 'TENANT_STATUS_CHANGE') {
        const nextActive = Boolean(nv.isActive);
        summary = `University portal ${nextActive ? 'activated' : 'suspended'} (${log.university?.code ?? 'university'})`;
      }

      if (query.search && query.search.trim()) {
        const needle = query.search.trim().toLowerCase();
        const hay = [
          log.university?.name,
          log.university?.code,
          targetUserName,
          targetUserEmail,
          changedByName,
          changedByEmail,
          changedByRole,
          summary,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(needle)) {
          continue;
        }
      }

      mapped.push({
        id: log.id,
        createdAt: log.createdAt,
        universityId: log.universityId ?? null,
        universityCode: log.university?.code ?? null,
        universityName: log.university?.name ?? null,
        actionType: resolvedActionType,
        event: resolvedEvent || resolvedActionType,
        targetUserId,
        targetUserName,
        targetUserEmail,
        targetRoleCode,
        changedByUserId,
        changedByName,
        changedByEmail,
        changedByRole,
        impersonatedBy,
        summary,
        ipAddress: log.ipAddress ?? null,
      });
    }

    const total = mapped.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;

    return {
      data: mapped.slice(start, start + limit),
      meta: {
        total,
        page: safePage,
        limit,
        totalPages,
      },
    };
  }

  async updateTenantStatus(
    tenantId: number,
    dto: UpdateTenantStatusDto,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<SuperAdminTenantItem> {
    let nextIsActive: boolean;
    if (dto.isActive !== undefined) {
      nextIsActive = Boolean(dto.isActive);
    } else if (dto.status !== undefined) {
      nextIsActive = dto.status === 'ACTIVE';
    } else {
      throw new BadRequestException(
        'Provide isActive (boolean) or status (ACTIVE / SUSPENDED)',
      );
    }

    return this.updateTenant(
      tenantId,
      { isActive: nextIsActive },
      actor,
      meta,
    );
  }

  toTenantContext(u: University): TenantContext {
    return toPublicBranding(u);
  }
}
