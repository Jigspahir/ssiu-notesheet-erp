import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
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
  RequestMeta,
  TenantContext,
} from '../../common/interfaces';
import { normalizeUserPermissions } from '../../common/utils';
import {
  isReservedTenantSlug,
  isValidTenantSlugFormat,
  normalizeTenantSlugInput,
  normalizeUniversityCodeInput,
} from '../../common/utils/tenant-slug.util';
import { AuditService } from '../audit-logs';
import { Department, Role, University, User } from '../core/entities';
import {
  CreateUniversityTenantDto,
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
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensurePlatformSuperAdminSetup().catch((err: unknown) => {
      this.logger.warn(
        `Non-fatal platform SUPER_ADMIN startup check warning: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  private async ensurePlatformSuperAdminSetup(): Promise<void> {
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

    // Separate university-level ADMIN accounts (e.g. admin@swarrnim.edu.in) from SaaS owner
    await this.dataSource.query(`
      UPDATE \`${TABLE_NAMES.USERS}\` u
      INNER JOIN \`${TABLE_NAMES.ROLES}\` r ON r.\`id\` = u.\`role_id\`
      SET u.\`is_super_admin\` = 0
      WHERE r.\`code\` = 'ADMIN' AND u.\`is_super_admin\` = 1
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

    if (!university || !university.isActive) {
      throw new NotFoundException(
        `University portal '${normalized}' was not found or is inactive`,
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
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
        order: { id: 'ASC' },
      }),
      this.dataSource.query(
        `SELECT university_id AS universityId, COUNT(*) AS cnt FROM \`${TABLE_NAMES.USERS}\` WHERE deleted_at IS NULL GROUP BY university_id`,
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
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.dataSource.query(
        `SELECT COUNT(*) AS cnt FROM \`${TABLE_NAMES.USERS}\` WHERE university_id = ? AND deleted_at IS NULL`,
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

    const createdId = await this.dataSource.transaction(async (manager) => {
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
            actorRole: actor.role,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return university.id;
    });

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

    if (existing.slug === 'ssiu' && dto.isActive === false) {
      throw new BadRequestException(
        'The primary root university portal (ssiu) cannot be deactivated',
      );
    }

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
      isActive: existing.isActive,
    };

    if (dto.name !== undefined) existing.name = dto.name.trim();
    if (dto.shortName !== undefined) existing.shortName = dto.shortName;
    if (dto.logoUrl !== undefined) existing.logoUrl = dto.logoUrl;
    if (dto.tagline !== undefined) existing.tagline = dto.tagline;
    if (dto.domain !== undefined) existing.domain = dto.domain;
    if (dto.address !== undefined) existing.address = dto.address;
    if (dto.isActive !== undefined) existing.isActive = dto.isActive;

    await this.universityRepository.save(existing);

    await this.auditService.log({
      universityId: actor.universityId,
      userId: actor.userId,
      action: AuditAction.UPDATE,
      tableName: TABLE_NAMES.UNIVERSITIES,
      recordId: existing.id,
      oldValues,
      newValues: {
        slug: existing.slug,
        code: existing.code,
        name: existing.name,
        shortName: existing.shortName,
        logoUrl: existing.logoUrl,
        tagline: existing.tagline,
        isActive: existing.isActive,
      },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return this.getTenantWithStats(existing.id);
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

  toTenantContext(u: University): TenantContext {
    return toPublicBranding(u);
  }
}
