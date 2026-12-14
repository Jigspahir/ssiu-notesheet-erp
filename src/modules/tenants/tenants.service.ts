import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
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
import { isValidTenantSlugFormat } from '../../common/utils/tenant-slug.util';
import { AuditService } from '../audit-logs';
import { Department, Role, University, User } from '../core/entities';
import {
  CreateUniversityTenantDto,
  UpdateUniversityTenantDto,
} from './dto/tenants.dto';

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
export class TenantsService {
  constructor(
    @InjectRepository(University)
    private readonly universityRepository: Repository<University>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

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
    const universities = await this.universityRepository.find({
      order: { id: 'ASC' },
    });

    if (universities.length === 0) return [];

    const [userCounts, deptCounts, nsCounts] = await Promise.all([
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

  async createTenant(
    dto: CreateUniversityTenantDto,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<SuperAdminTenantItem> {
    const slug = dto.slug.trim().toLowerCase();
    const code = dto.code.trim().toUpperCase();
    const adminEmail = dto.adminEmail.trim().toLowerCase();

    const existingSlug = await this.universityRepository.findOne({
      where: { slug },
    });
    if (existingSlug) {
      throw new ConflictException(`Subdomain slug '${slug}' is already in use`);
    }

    const existingCode = await this.universityRepository.findOne({
      where: { code },
    });
    if (existingCode) {
      throw new ConflictException(`University code '${code}' already exists`);
    }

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

      const passwordHash = await bcrypt.hash(dto.adminPassword, 10);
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
            slug: university.slug,
            code: university.code,
            name: university.name,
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

    const all = await this.listAllTenants();
    const match = all.find((t) => t.id === createdId);
    if (!match) {
      throw new NotFoundException(`Created university #${createdId} not found`);
    }
    return match;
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
      const nextSlug = dto.slug.trim().toLowerCase();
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
      const nextCode = dto.code.trim().toUpperCase();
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

    const all = await this.listAllTenants();
    const match = all.find((t) => t.id === existing.id);
    if (!match) {
      throw new NotFoundException(`University #${existing.id} not found`);
    }
    return match;
  }

  toTenantContext(u: University): TenantContext {
    return toPublicBranding(u);
  }
}
