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
import { DataSource, EntityManager, Repository } from 'typeorm';
import { ROLE_DEFINITIONS, TABLE_NAMES } from '../../common/constants';
import {
  AccessScope,
  AuditAction,
  BillingCycle,
  DepartmentType,
  NotesheetType,
  RoleCode,
  SubscriptionPaymentStatus,
  SubscriptionPlan,
} from '../../common/enums';
import type {
  AuthenticatedUser,
  JwtPayload,
  RequestMeta,
  TenantContext,
} from '../../common/interfaces';
import {
  addMonthsToIsoDate,
  assertTenantUserQuota,
  buildTenantPortalLoginUrl,
  computeSubscriptionExpiryMeta,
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
  NotesheetCategory,
  Role,
  SaasInvoice,
  University,
  User,
  UserAssignmentHistory,
} from '../core/entities';
import {
  CreateTenantUserDto,
  CreateUniversityTenantDto,
  ListSecurityLogsQueryDto,
  RecordSaasPaymentDto,
  ResetTenantUserPasswordDto,
  UpdateTenantPasswordPolicyDto,
  UpdateTenantStatusDto,
  UpdateTenantSubscriptionDto,
  UpdateUniversityTenantDto,
} from './dto/tenants.dto';
import { SaasInvoicePdfService } from './saas-invoice-pdf.service';
import {
  TenantDomainProvisioningResult,
  TenantDomainProvisioningService,
} from './tenant-domain-provisioning.service';

const PLAN_DEFAULT_QUOTAS: Record<SubscriptionPlan, number> = {
  [SubscriptionPlan.TRIAL]: 100,
  [SubscriptionPlan.STARTER]: 250,
  [SubscriptionPlan.PRO]: 500,
  [SubscriptionPlan.ENTERPRISE]: 1000,
};

const DEFAULT_ORG_UNIT_TEMPLATES: ReadonlyArray<{
  code: string;
  name: string;
  type: DepartmentType;
}> = [
  {
    code: 'GEN_ADMIN',
    name: 'General Administration',
    type: DepartmentType.OFFICE,
  },
  {
    code: 'RO_OFFICE',
    name: 'Registrar Office',
    type: DepartmentType.OFFICE,
  },
  {
    code: 'ACCOUNTS_FIN',
    name: 'Accounts & Finance',
    type: DepartmentType.OFFICE,
  },
  {
    code: 'ACAD_AFFAIRS',
    name: 'Academic Affairs',
    type: DepartmentType.DEPARTMENT,
  },
  {
    code: 'EXAM_CELL',
    name: 'Examination Cell',
    type: DepartmentType.OFFICE,
  },
  {
    code: 'IT_ERP_CELL',
    name: 'IT & ERP Cell',
    type: DepartmentType.OFFICE,
  },
];

const STARTER_NOTESHEET_CATEGORIES: ReadonlyArray<{
  code: string;
  name: string;
  description: string;
  notesheetType: NotesheetType;
  sortOrder: number;
}> = [
  {
    code: 'EVENT_WORKSHOP_BUDGET',
    name: 'Event & Workshop Budget',
    description:
      'Seminars, workshops, conferences, guest lectures, and campus events',
    notesheetType: NotesheetType.EVENT,
    sortOrder: 1,
  },
  {
    code: 'PURCHASE_PROCUREMENT',
    name: 'Purchase & Procurement',
    description:
      'Lab equipment, software licenses, consumables, and vendor quotations',
    notesheetType: NotesheetType.PROCUREMENT,
    sortOrder: 2,
  },
  {
    code: 'ADMINISTRATIVE_APPROVAL',
    name: 'Administrative Approval',
    description:
      'General administrative sanctions, policy approvals, and office circulars',
    notesheetType: NotesheetType.ADMINISTRATIVE,
    sortOrder: 3,
  },
  {
    code: 'IT_INFRASTRUCTURE_REQUEST',
    name: 'IT & Infrastructure Request',
    description:
      'IT hardware, campus networking, ERP configuration, and facility upgrades',
    notesheetType: NotesheetType.INFRASTRUCTURE,
    sortOrder: 4,
  },
];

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

export interface OnboardingSummary {
  seedStandardStructure: boolean;
  seededRoles: string[];
  seededOrgUnits: Array<{ code: string; name: string; type: DepartmentType }>;
  seededCategories: Array<{
    code: string;
    name: string;
    notesheetType: NotesheetType;
  }>;
  planName: SubscriptionPlan;
  maxUsers: number;
  billingCycle: BillingCycle;
  annualAmount: number;
  paymentStatus: SubscriptionPaymentStatus;
  subscriptionStartDate: string | null;
  subscriptionEndDate: string | null;
  initialInvoiceNumber: string | null;
}

export interface SeedDefaultStructureResponse {
  tenant: SuperAdminTenantItem;
  rolesCreated: number;
  rolesExisting: number;
  orgUnitsCreated: number;
  orgUnitsExisting: number;
  categoriesCreated: number;
  categoriesExisting: number;
  seededRoles: string[];
  seededOrgUnits: Array<{ code: string; name: string; type: DepartmentType }>;
  seededCategories: Array<{
    code: string;
    name: string;
    notesheetType: NotesheetType;
  }>;
}

export interface SaasInvoiceItem {
  id: number;
  universityId: number;
  invoiceNumber: string;
  planName: SubscriptionPlan;
  maxUsers: number | null;
  billingCycle: BillingCycle | string;
  amount: number;
  paymentStatus: SubscriptionPaymentStatus;
  paymentMethod: string | null;
  transactionReference: string | null;
  paidAt: Date | null;
  periodStart: string | null;
  periodEnd: string | null;
  notes: string | null;
  createdAt: Date;
}

export interface TenantBillingResponse {
  tenant: SuperAdminTenantItem;
  invoices: SaasInvoiceItem[];
}

export interface SuperAdminTenantItem extends PublicTenantBranding {
  domain: string | null;
  address: string | null;
  planName: SubscriptionPlan;
  maxUsers: number;
  billingCycle: BillingCycle;
  annualAmount: number;
  subscriptionStartDate: string | null;
  subscriptionEndDate: string | null;
  paymentStatus: SubscriptionPaymentStatus;
  autoSuspendOnExpiry: boolean;
  daysUntilExpiry: number | null;
  isExpiringSoon: boolean;
  isExpired: boolean;
  createdAt: Date;
  updatedAt: Date;
  stats: {
    usersCount: number;
    departmentsCount: number;
    notesheetsCount: number;
    categoriesCount: number;
  };
  provisioning?: TenantDomainProvisioningResult;
  adminCredential?: OneTimeCredentialExportItem;
  onboardingSummary?: OnboardingSummary;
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
    private readonly invoicePdfService: SaasInvoicePdfService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensurePlatformSuperAdminSetup().catch((err: unknown) => {
      this.logger.warn(
        `Non-fatal platform SUPER_ADMIN startup check warning: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  private async ensurePlatformSuperAdminSetup(): Promise<void> {
    const universityColSpecs: Array<{ col: string; ddl: string }> = [
      {
        col: 'allow_self_password_change',
        ddl: 'ADD COLUMN `allow_self_password_change` TINYINT(1) NOT NULL DEFAULT 1',
      },
      {
        col: 'plan_name',
        ddl: "ADD COLUMN `plan_name` VARCHAR(30) NOT NULL DEFAULT 'TRIAL'",
      },
      {
        col: 'max_users',
        ddl: 'ADD COLUMN `max_users` INT UNSIGNED NOT NULL DEFAULT 100',
      },
      {
        col: 'billing_cycle',
        ddl: "ADD COLUMN `billing_cycle` VARCHAR(20) NOT NULL DEFAULT 'ANNUAL'",
      },
      {
        col: 'annual_amount',
        ddl: 'ADD COLUMN `annual_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00',
      },
      {
        col: 'subscription_start_date',
        ddl: 'ADD COLUMN `subscription_start_date` DATE NULL',
      },
      {
        col: 'subscription_end_date',
        ddl: 'ADD COLUMN `subscription_end_date` DATE NULL',
      },
      {
        col: 'payment_status',
        ddl: "ADD COLUMN `payment_status` VARCHAR(20) NOT NULL DEFAULT 'TRIAL'",
      },
      {
        col: 'auto_suspend_on_expiry',
        ddl: 'ADD COLUMN `auto_suspend_on_expiry` TINYINT(1) NOT NULL DEFAULT 0',
      },
    ];

    let addedPlanColumn = false;
    for (const spec of universityColSpecs) {
      const colCheck = (await this.dataSource.query(
        `SELECT COUNT(*) AS cnt
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = ?
           AND COLUMN_NAME = ?`,
        [TABLE_NAMES.UNIVERSITIES, spec.col],
      )) as Array<{ cnt: string | number }>;
      if (Number(colCheck[0]?.cnt ?? 0) === 0) {
        await this.dataSource.query(
          `ALTER TABLE \`${TABLE_NAMES.UNIVERSITIES}\` ${spec.ddl}`,
        );
        if (spec.col === 'plan_name' || spec.col === 'max_users') {
          addedPlanColumn = true;
        }
      }
    }

    if (addedPlanColumn) {
      await this.dataSource.query(`
        UPDATE \`${TABLE_NAMES.UNIVERSITIES}\`
        SET \`plan_name\` = 'ENTERPRISE',
            \`max_users\` = 1000,
            \`billing_cycle\` = 'ANNUAL',
            \`payment_status\` = 'PAID',
            \`auto_suspend_on_expiry\` = 0
        WHERE \`slug\` = 'ssiu'
          AND \`plan_name\` = 'TRIAL'
      `);
    }

    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.SAAS_INVOICES}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`invoice_number\` VARCHAR(64) NOT NULL,
        \`plan_name\` VARCHAR(30) NOT NULL,
        \`max_users\` INT UNSIGNED NULL,
        \`billing_cycle\` VARCHAR(30) NOT NULL,
        \`amount\` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
        \`payment_status\` VARCHAR(20) NOT NULL DEFAULT 'PAID',
        \`payment_method\` VARCHAR(60) NULL,
        \`transaction_reference\` VARCHAR(150) NULL,
        \`paid_at\` DATETIME NULL,
        \`period_start\` DATE NULL,
        \`period_end\` DATE NULL,
        \`notes\` VARCHAR(500) NULL,
        \`recorded_by_user_id\` INT UNSIGNED NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`IDX_saas_invoices_number\` (\`invoice_number\`),
        KEY \`IDX_saas_invoices_univ_created\` (\`university_id\`, \`created_at\`),
        CONSTRAINT \`FK_saas_invoices_university\`
          FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`)
          ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const invMaxUsersCheck = (await this.dataSource.query(
      `SELECT COUNT(*) AS cnt
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = ?
         AND COLUMN_NAME = ?`,
      [TABLE_NAMES.SAAS_INVOICES, 'max_users'],
    )) as Array<{ cnt: string | number }>;
    if (Number(invMaxUsersCheck[0]?.cnt ?? 0) === 0) {
      await this.dataSource.query(`
        ALTER TABLE \`${TABLE_NAMES.SAAS_INVOICES}\`
        ADD COLUMN \`max_users\` INT UNSIGNED NULL AFTER \`plan_name\`
      `);
    }
    await this.dataSource.query(`
      ALTER TABLE \`${TABLE_NAMES.SAAS_INVOICES}\`
      MODIFY COLUMN \`billing_cycle\` VARCHAR(30) NOT NULL
    `);

    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.NOTESHEET_CATEGORIES}\` (
        \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        \`deleted_at\` DATETIME(6) NULL,
        \`university_id\` INT UNSIGNED NOT NULL,
        \`code\` VARCHAR(60) NOT NULL,
        \`name\` VARCHAR(150) NOT NULL,
        \`description\` VARCHAR(500) NULL,
        \`notesheet_type\` VARCHAR(50) NOT NULL DEFAULT 'GENERAL',
        \`sort_order\` INT UNSIGNED NOT NULL DEFAULT 0,
        \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`IDX_ns_categories_univ_code\` (\`university_id\`, \`code\`),
        KEY \`IDX_ns_categories_univ_active\` (\`university_id\`, \`is_active\`, \`sort_order\`),
        CONSTRAINT \`FK_ns_categories_university\`
          FOREIGN KEY (\`university_id\`) REFERENCES \`${TABLE_NAMES.UNIVERSITIES}\` (\`id\`)
          ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const colRows = (await this.dataSource.query(`
      SELECT COLUMN_TYPE AS colType
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = '${TABLE_NAMES.ROLES}'
        AND COLUMN_NAME = 'code'
      LIMIT 1
    `)) as Array<{ colType: string }>;

    const currentType = colRows[0]?.colType ?? '';
    if (
      currentType &&
      (!currentType.includes("'SUPER_ADMIN'") ||
        !currentType.includes("'PRESIDENT'"))
    ) {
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

  private toTenantItem(
    u: University,
    counts: {
      usersCount: number;
      departmentsCount: number;
      notesheetsCount: number;
      categoriesCount: number;
    },
  ): SuperAdminTenantItem {
    const expiryMeta = computeSubscriptionExpiryMeta(u.subscriptionEndDate);
    return {
      ...toPublicBranding(u),
      domain: u.domain ?? null,
      address: u.address ?? null,
      planName: (u.planName as SubscriptionPlan) || SubscriptionPlan.TRIAL,
      maxUsers: Number(u.maxUsers ?? 100),
      billingCycle: (u.billingCycle as BillingCycle) || BillingCycle.ANNUAL,
      annualAmount: Number(u.annualAmount ?? 0),
      subscriptionStartDate: u.subscriptionStartDate
        ? String(u.subscriptionStartDate).slice(0, 10)
        : null,
      subscriptionEndDate: u.subscriptionEndDate
        ? String(u.subscriptionEndDate).slice(0, 10)
        : null,
      paymentStatus:
        (u.paymentStatus as SubscriptionPaymentStatus) ||
        SubscriptionPaymentStatus.TRIAL,
      autoSuspendOnExpiry: Boolean(u.autoSuspendOnExpiry),
      daysUntilExpiry: expiryMeta.daysUntilExpiry,
      isExpiringSoon: expiryMeta.isExpiringSoon,
      isExpired: expiryMeta.isExpired,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      stats: counts,
    };
  }

  private async enforceAutoSuspendIfExpired(
    universities: University[],
  ): Promise<void> {
    const today = new Date().toISOString().slice(0, 10);
    for (const u of universities) {
      if (
        u.isActive &&
        Boolean(u.autoSuspendOnExpiry) &&
        u.subscriptionEndDate &&
        String(u.subscriptionEndDate).slice(0, 10) < today
      ) {
        u.isActive = false;
        await this.universityRepository.update({ id: u.id }, { isActive: false });
        await this.auditService
          .log({
            universityId: u.id,
            userId: null,
            action: AuditAction.UPDATE,
            tableName: TABLE_NAMES.UNIVERSITIES,
            recordId: u.id,
            oldValues: { isActive: true },
            newValues: {
              event: 'AUTO_SUSPENDED_ON_EXPIRY',
              actionType: 'TENANT_STATUS_CHANGE',
              status: 'SUSPENDED',
              isActive: false,
              targetUserName: `${u.name} (${u.code})`,
              targetUserEmail: `${u.slug}.erp.jaymurlidhargroup.co.in`,
              subscriptionEndDate: u.subscriptionEndDate,
            },
          })
          .catch(() => undefined);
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

    await this.enforceAutoSuspendIfExpired([university]);

    if (!university.isActive) {
      throw new ForbiddenException(
        `University portal '${university.name}' (${university.slug}) is currently suspended. Please contact platform administration.`,
      );
    }

    return toPublicBranding(university);
  }

  async listAllTenants(): Promise<SuperAdminTenantItem[]> {
    const [universities, userCounts, deptCounts, nsCounts, catCounts] =
      await Promise.all([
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
            planName: true,
            maxUsers: true,
            billingCycle: true,
            annualAmount: true,
            subscriptionStartDate: true,
            subscriptionEndDate: true,
            paymentStatus: true,
            autoSuspendOnExpiry: true,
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
        this.dataSource.query(
          `SELECT university_id AS universityId, COUNT(*) AS cnt FROM \`${TABLE_NAMES.NOTESHEET_CATEGORIES}\` WHERE deleted_at IS NULL GROUP BY university_id`,
        ) as Promise<Array<{ universityId: number; cnt: string | number }>>,
      ]);

    if (universities.length === 0) return [];

    await this.enforceAutoSuspendIfExpired(universities);

    const userMap = new Map(
      userCounts.map((r) => [Number(r.universityId), Number(r.cnt)]),
    );
    const deptMap = new Map(
      deptCounts.map((r) => [Number(r.universityId), Number(r.cnt)]),
    );
    const nsMap = new Map(
      nsCounts.map((r) => [Number(r.universityId), Number(r.cnt)]),
    );
    const catMap = new Map(
      catCounts.map((r) => [Number(r.universityId), Number(r.cnt)]),
    );

    return universities.map((u) =>
      this.toTenantItem(u, {
        usersCount: userMap.get(u.id) ?? 0,
        departmentsCount: deptMap.get(u.id) ?? 0,
        notesheetsCount: nsMap.get(u.id) ?? 0,
        categoriesCount: catMap.get(u.id) ?? 0,
      }),
    );
  }

  private async getTenantWithStats(id: number): Promise<SuperAdminTenantItem> {
    const [u, userRows, deptRows, nsRows, catRows] = await Promise.all([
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
          planName: true,
          maxUsers: true,
          billingCycle: true,
          annualAmount: true,
          subscriptionStartDate: true,
          subscriptionEndDate: true,
          paymentStatus: true,
          autoSuspendOnExpiry: true,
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
      this.dataSource.query(
        `SELECT COUNT(*) AS cnt FROM \`${TABLE_NAMES.NOTESHEET_CATEGORIES}\` WHERE university_id = ? AND deleted_at IS NULL`,
        [id],
      ) as Promise<Array<{ cnt: string | number }>>,
    ]);

    if (!u) {
      throw new NotFoundException(`University #${id} not found`);
    }

    await this.enforceAutoSuspendIfExpired([u]);

    return this.toTenantItem(u, {
      usersCount: Number(userRows[0]?.cnt ?? 0),
      departmentsCount: Number(deptRows[0]?.cnt ?? 0),
      notesheetsCount: Number(nsRows[0]?.cnt ?? 0),
      categoriesCount: Number(catRows[0]?.cnt ?? 0),
    });
  }

  private async seedStandardStructureInManager(
    manager: EntityManager,
    universityId: number,
    options?: {
      customPrimaryUnitName?: string | null;
      customPrimaryUnitCode?: string | null;
    },
  ): Promise<{
    rolesCreated: number;
    rolesExisting: number;
    orgUnitsCreated: number;
    orgUnitsExisting: number;
    categoriesCreated: number;
    categoriesExisting: number;
    seededRoles: string[];
    seededOrgUnits: Array<{ code: string; name: string; type: DepartmentType }>;
    seededCategories: Array<{
      code: string;
      name: string;
      notesheetType: NotesheetType;
    }>;
    primaryAdminUnit: Department;
    adminRole: Role;
  }> {
    const roleRepo = manager.getRepository(Role);
    const deptRepo = manager.getRepository(Department);
    const categoryRepo = manager.getRepository(NotesheetCategory);

    const existingRoles = await roleRepo.find({ where: { universityId } });
    const roleByCode = new Map(existingRoles.map((r) => [r.code, r]));

    let rolesCreated = 0;
    let rolesExisting = 0;
    const seededRoles: string[] = [];
    let adminRole: Role | null = roleByCode.get(RoleCode.ADMIN) ?? null;

    for (const def of ROLE_DEFINITIONS) {
      if (def.code === RoleCode.SUPER_ADMIN) {
        continue;
      }
      let role = roleByCode.get(def.code);
      if (!role) {
        role = await roleRepo.save(
          roleRepo.create({
            universityId,
            code: def.code,
            name: def.name,
            description: def.description,
            hierarchyLevel: def.hierarchyLevel,
            isSystem: def.isSystem,
          }),
        );
        roleByCode.set(def.code, role);
        rolesCreated += 1;
      } else {
        rolesExisting += 1;
      }
      if (def.code === RoleCode.ADMIN) {
        adminRole = role;
      }
      seededRoles.push(role.code);
    }

    if (!adminRole) {
      throw new Error('Failed to provision ADMIN role for university');
    }

    const existingDepts = await deptRepo.find({ where: { universityId } });
    const deptByCode = new Map(
      existingDepts.map((d) => [d.code.trim().toUpperCase(), d]),
    );
    const deptByName = new Map(
      existingDepts.map((d) => [d.name.trim().toLowerCase(), d]),
    );

    const primaryCode =
      options?.customPrimaryUnitCode?.trim().toUpperCase() || 'GEN_ADMIN';
    const primaryName =
      options?.customPrimaryUnitName?.trim() || 'General Administration';

    const unitBlueprints = DEFAULT_ORG_UNIT_TEMPLATES.map((tpl) =>
      tpl.code === 'GEN_ADMIN'
        ? { code: primaryCode, name: primaryName, type: tpl.type }
        : tpl,
    );

    let orgUnitsCreated = 0;
    let orgUnitsExisting = 0;
    const seededOrgUnits: Array<{
      code: string;
      name: string;
      type: DepartmentType;
    }> = [];
    let primaryAdminUnit: Department | null =
      deptByCode.get(primaryCode) ??
      deptByName.get(primaryName.toLowerCase()) ??
      null;

    for (const unit of unitBlueprints) {
      const codeKey = unit.code.trim().toUpperCase();
      const nameKey = unit.name.trim().toLowerCase();
      let dept = deptByCode.get(codeKey) ?? deptByName.get(nameKey) ?? null;
      if (!dept) {
        dept = await deptRepo.save(
          deptRepo.create({
            universityId,
            code: codeKey,
            name: unit.name,
            type: unit.type,
            parentId: null,
            isActive: true,
            allowDirectRegistrar: unit.code === 'RO_OFFICE',
          }),
        );
        deptByCode.set(codeKey, dept);
        deptByName.set(nameKey, dept);
        orgUnitsCreated += 1;
      } else {
        orgUnitsExisting += 1;
      }
      if (!primaryAdminUnit || codeKey === primaryCode) {
        primaryAdminUnit = dept;
      }
      seededOrgUnits.push({
        code: dept.code,
        name: dept.name,
        type: dept.type,
      });
    }

    if (!primaryAdminUnit) {
      primaryAdminUnit = existingDepts[0];
    }

    const existingCategories = await categoryRepo.find({
      where: { universityId },
    });
    const catByCode = new Map(
      existingCategories.map((c) => [c.code.trim().toUpperCase(), c]),
    );
    const catByName = new Map(
      existingCategories.map((c) => [c.name.trim().toLowerCase(), c]),
    );

    let categoriesCreated = 0;
    let categoriesExisting = 0;
    const seededCategories: Array<{
      code: string;
      name: string;
      notesheetType: NotesheetType;
    }> = [];

    for (const catSpec of STARTER_NOTESHEET_CATEGORIES) {
      const codeKey = catSpec.code.trim().toUpperCase();
      const nameKey = catSpec.name.trim().toLowerCase();
      let cat = catByCode.get(codeKey) ?? catByName.get(nameKey) ?? null;
      if (!cat) {
        cat = await categoryRepo.save(
          categoryRepo.create({
            universityId,
            code: codeKey,
            name: catSpec.name,
            description: catSpec.description,
            notesheetType: catSpec.notesheetType,
            sortOrder: catSpec.sortOrder,
            isActive: true,
          }),
        );
        catByCode.set(codeKey, cat);
        catByName.set(nameKey, cat);
        categoriesCreated += 1;
      } else {
        categoriesExisting += 1;
      }
      seededCategories.push({
        code: cat.code,
        name: cat.name,
        notesheetType: cat.notesheetType,
      });
    }

    return {
      rolesCreated,
      rolesExisting,
      orgUnitsCreated,
      orgUnitsExisting,
      categoriesCreated,
      categoriesExisting,
      seededRoles,
      seededOrgUnits,
      seededCategories,
      primaryAdminUnit,
      adminRole,
    };
  }

  private async generateNextInvoiceNumber(
    manager: EntityManager,
  ): Promise<string> {
    const year = new Date().getUTCFullYear();
    const prefix = `JMG-INV-${year}-`;
    const rows = (await manager.query(
      `SELECT invoice_number AS invoiceNumber
       FROM \`${TABLE_NAMES.SAAS_INVOICES}\`
       WHERE invoice_number LIKE ?
       ORDER BY id DESC
       LIMIT 1`,
      [`${prefix}%`],
    )) as Array<{ invoiceNumber: string }>;

    let nextSeq = 1;
    const latest = rows[0]?.invoiceNumber;
    if (latest && latest.startsWith(prefix)) {
      const tail = Number(latest.slice(prefix.length));
      if (Number.isInteger(tail) && tail >= 1) {
        nextSeq = tail + 1;
      }
    }
    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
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
    const seedStandardStructure = dto.seedStandardStructure !== false;
    const planName = dto.planName ?? SubscriptionPlan.TRIAL;
    const billingCycle = dto.billingCycle ?? BillingCycle.ANNUAL;
    const maxUsers =
      dto.maxUsers !== undefined
        ? Number(dto.maxUsers)
        : PLAN_DEFAULT_QUOTAS[planName] ?? 100;
    const annualAmount = Number(dto.annualAmount ?? 0);
    const todayIso = new Date().toISOString().slice(0, 10);
    const subscriptionStartDate = dto.subscriptionStartDate ?? todayIso;
    const subscriptionEndDate =
      dto.subscriptionEndDate ??
      (planName === SubscriptionPlan.TRIAL
        ? addMonthsToIsoDate(subscriptionStartDate, 1)
        : billingCycle === BillingCycle.MONTHLY
          ? addMonthsToIsoDate(subscriptionStartDate, 1)
          : addMonthsToIsoDate(subscriptionStartDate, 12));
    const paymentStatus =
      dto.paymentStatus ??
      (annualAmount > 0
        ? SubscriptionPaymentStatus.PAID
        : planName === SubscriptionPlan.TRIAL
          ? SubscriptionPaymentStatus.TRIAL
          : SubscriptionPaymentStatus.DUE);
    const autoSuspendOnExpiry = dto.autoSuspendOnExpiry ?? false;

    if (
      annualAmount > 0 &&
      paymentStatus === SubscriptionPaymentStatus.PAID &&
      planName === SubscriptionPlan.TRIAL
    ) {
      throw new BadRequestException(
        'Cannot create a PAID invoice on the TRIAL plan. Select STARTER, PRO, or ENTERPRISE for paid subscriptions.',
      );
    }

    const snapshotCycle = this.deriveBillingCycleLabel(
      subscriptionStartDate,
      subscriptionEndDate,
      billingCycle,
    );

    const createdOutcome = await this.dataSource.transaction(async (manager) => {
      const uniRepo = manager.getRepository(University);
      const roleRepo = manager.getRepository(Role);
      const deptRepo = manager.getRepository(Department);
      const userRepo = manager.getRepository(User);
      const invoiceRepo = manager.getRepository(SaasInvoice);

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
          planName,
          maxUsers,
          billingCycle,
          annualAmount: annualAmount.toFixed(2),
          subscriptionStartDate,
          subscriptionEndDate,
          paymentStatus,
          autoSuspendOnExpiry,
          isActive: true,
        }),
      );

      let adminRole: Role | null = null;
      let defaultDept: Department;
      let seededRoles: string[] = [];
      let seededOrgUnits: Array<{
        code: string;
        name: string;
        type: DepartmentType;
      }> = [];
      let seededCategories: Array<{
        code: string;
        name: string;
        notesheetType: NotesheetType;
      }> = [];

      if (seedStandardStructure) {
        const seeded = await this.seedStandardStructureInManager(
          manager,
          university.id,
          {
            customPrimaryUnitName: dto.defaultDepartmentName,
            customPrimaryUnitCode: dto.defaultDepartmentCode,
          },
        );
        adminRole = seeded.adminRole;
        defaultDept = seeded.primaryAdminUnit;
        seededRoles = seeded.seededRoles;
        seededOrgUnits = seeded.seededOrgUnits;
        seededCategories = seeded.seededCategories;
      } else {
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
          seededRoles.push(savedRole.code);
          if (def.code === RoleCode.ADMIN) {
            adminRole = savedRole;
          }
        }

        if (!adminRole) {
          throw new Error('Failed to provision ADMIN role for university');
        }

        defaultDept = await deptRepo.save(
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
        seededOrgUnits = [
          {
            code: defaultDept.code,
            name: defaultDept.name,
            type: defaultDept.type,
          },
        ];
      }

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

      let initialInvoiceNumber: string | null = null;
      if (annualAmount > 0 || paymentStatus === SubscriptionPaymentStatus.PAID) {
        initialInvoiceNumber = await this.generateNextInvoiceNumber(manager);
        await invoiceRepo.save(
          invoiceRepo.create({
            universityId: university.id,
            invoiceNumber: initialInvoiceNumber,
            planName,
            maxUsers,
            billingCycle: snapshotCycle,
            amount: annualAmount.toFixed(2),
            paymentStatus,
            paymentMethod: 'Onboarding Invoice',
            transactionReference:
              paymentStatus === SubscriptionPaymentStatus.PAID
                ? 'DIRECT / CASH'
                : null,
            paidAt:
              paymentStatus === SubscriptionPaymentStatus.PAID
                ? new Date()
                : null,
            periodStart: subscriptionStartDate,
            periodEnd: subscriptionEndDate,
            notes: `Initial ${planName} subscription created during university onboarding.`,
            recordedByUserId: actor.userId,
          }),
        );
      }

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
            seedStandardStructure,
            planName,
            maxUsers,
            billingCycle,
            annualAmount,
            paymentStatus,
            initialInvoiceNumber,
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
        onboardingSummary: {
          seedStandardStructure,
          seededRoles,
          seededOrgUnits,
          seededCategories,
          planName,
          maxUsers,
          billingCycle,
          annualAmount,
          paymentStatus,
          subscriptionStartDate,
          subscriptionEndDate,
          initialInvoiceNumber,
        } satisfies OnboardingSummary,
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
      onboardingSummary: createdOutcome.onboardingSummary,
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
    if (dto.planName !== undefined) existing.planName = dto.planName;
    if (dto.maxUsers !== undefined) existing.maxUsers = Number(dto.maxUsers);
    if (dto.billingCycle !== undefined) existing.billingCycle = dto.billingCycle;
    if (dto.annualAmount !== undefined) {
      existing.annualAmount = Number(dto.annualAmount).toFixed(2);
    }
    if (dto.subscriptionStartDate !== undefined) {
      existing.subscriptionStartDate = dto.subscriptionStartDate;
    }
    if (dto.subscriptionEndDate !== undefined) {
      existing.subscriptionEndDate = dto.subscriptionEndDate;
    }
    if (dto.paymentStatus !== undefined) {
      existing.paymentStatus = dto.paymentStatus;
    }
    if (dto.autoSuspendOnExpiry !== undefined) {
      existing.autoSuspendOnExpiry = dto.autoSuspendOnExpiry;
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

    await assertTenantUserQuota(this.dataSource, tenantId, 1);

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

    await assertTenantUserQuota(this.dataSource, tenantId, 1);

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
        entities: [
          TABLE_NAMES.USERS,
          TABLE_NAMES.UNIVERSITIES,
          TABLE_NAMES.SAAS_INVOICES,
        ],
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
      } else if (resolvedActionType === 'STRUCTURE_SEEDED') {
        summary = `Seeded standard university structure for ${log.university?.code ?? 'university'}`;
      } else if (resolvedActionType === 'SUBSCRIPTION_UPDATED') {
        summary = `Updated SaaS plan & quota (${String(nv.planName ?? '')}) for ${log.university?.code ?? 'university'}`;
      } else if (resolvedActionType === 'PAYMENT_RECORDED') {
        summary = `Recorded SaaS payment ${String(nv.invoiceNumber ?? '')} (${String(nv.amount ?? '')}) for ${log.university?.code ?? 'university'}`;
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

  async seedTenantDefaultStructure(
    tenantId: number,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<SeedDefaultStructureResponse> {
    const existing = await this.universityRepository.findOne({
      where: { id: tenantId },
    });
    if (!existing) {
      throw new NotFoundException(`University #${tenantId} not found`);
    }

    const seeded = await this.dataSource.transaction(async (manager) => {
      const outcome = await this.seedStandardStructureInManager(
        manager,
        tenantId,
      );

      await this.auditService.log(
        {
          universityId: tenantId,
          userId: actor.userId,
          action: AuditAction.UPDATE,
          tableName: TABLE_NAMES.UNIVERSITIES,
          recordId: tenantId,
          newValues: {
            event: 'STANDARD_STRUCTURE_SEEDED',
            actionType: 'STRUCTURE_SEEDED',
            targetUserId: actor.userId,
            targetUserName: `${existing.name} (${existing.code})`,
            targetUserEmail: `${existing.slug}.erp.jaymurlidhargroup.co.in`,
            changedByUserId: actor.userId,
            changedByName: actor.fullName,
            changedByRole: actor.role,
            rolesCreated: outcome.rolesCreated,
            orgUnitsCreated: outcome.orgUnitsCreated,
            categoriesCreated: outcome.categoriesCreated,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return outcome;
    });

    const tenant = await this.getTenantWithStats(tenantId);
    return {
      tenant,
      rolesCreated: seeded.rolesCreated,
      rolesExisting: seeded.rolesExisting,
      orgUnitsCreated: seeded.orgUnitsCreated,
      orgUnitsExisting: seeded.orgUnitsExisting,
      categoriesCreated: seeded.categoriesCreated,
      categoriesExisting: seeded.categoriesExisting,
      seededRoles: seeded.seededRoles,
      seededOrgUnits: seeded.seededOrgUnits,
      seededCategories: seeded.seededCategories,
    };
  }

  private deriveBillingCycleLabel(
    periodStart: string | null | undefined,
    periodEnd: string | null | undefined,
    fallbackCycle: BillingCycle | string = BillingCycle.ANNUAL,
  ): string {
    if (!periodStart || !periodEnd) {
      return String(fallbackCycle || BillingCycle.ANNUAL);
    }
    const startMs = Date.parse(`${String(periodStart).slice(0, 10)}T00:00:00Z`);
    const endMs = Date.parse(`${String(periodEnd).slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      return String(fallbackCycle || BillingCycle.ANNUAL);
    }
    const days = Math.round((endMs - startMs) / 86_400_000);
    if (days >= 25 && days <= 35) return 'MONTHLY';
    if (days >= 80 && days <= 100) return 'QUARTERLY';
    if (days >= 170 && days <= 195) return 'HALF-YEAR';
    if (days >= 350 && days <= 385) return 'ANNUAL';
    if (days >= 700 && days <= 760) return '2-YEAR';
    if (days >= 1065 && days <= 1130) return '3-YEAR';
    return 'CUSTOM';
  }

  private toInvoiceItem(inv: SaasInvoice): SaasInvoiceItem {
    return {
      id: inv.id,
      universityId: inv.universityId,
      invoiceNumber: inv.invoiceNumber,
      planName: inv.planName,
      maxUsers: inv.maxUsers ?? null,
      billingCycle: inv.billingCycle,
      amount: Number(inv.amount ?? 0),
      paymentStatus: inv.paymentStatus,
      paymentMethod: inv.paymentMethod ?? null,
      transactionReference: inv.transactionReference ?? null,
      paidAt: inv.paidAt ?? null,
      periodStart: inv.periodStart ? String(inv.periodStart).slice(0, 10) : null,
      periodEnd: inv.periodEnd ? String(inv.periodEnd).slice(0, 10) : null,
      notes: inv.notes ?? null,
      createdAt: inv.createdAt,
    };
  }

  async getTenantBilling(tenantId: number): Promise<TenantBillingResponse> {
    const [tenant, invoices] = await Promise.all([
      this.getTenantWithStats(tenantId),
      this.dataSource.getRepository(SaasInvoice).find({
        where: { universityId: tenantId },
        order: { createdAt: 'DESC', id: 'DESC' },
      }),
    ]);

    return {
      tenant,
      invoices: invoices.map((inv) => this.toInvoiceItem(inv)),
    };
  }

  async updateTenantSubscription(
    tenantId: number,
    dto: UpdateTenantSubscriptionDto,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<SuperAdminTenantItem> {
    const existing = await this.universityRepository.findOne({
      where: { id: tenantId },
    });
    if (!existing) {
      throw new NotFoundException(`University #${tenantId} not found`);
    }

    const oldValues = {
      planName: existing.planName,
      maxUsers: existing.maxUsers,
      billingCycle: existing.billingCycle,
      annualAmount: Number(existing.annualAmount ?? 0),
      subscriptionStartDate: existing.subscriptionStartDate,
      subscriptionEndDate: existing.subscriptionEndDate,
      paymentStatus: existing.paymentStatus,
      autoSuspendOnExpiry: existing.autoSuspendOnExpiry,
    };

    if (dto.planName !== undefined) {
      existing.planName = dto.planName;
      if (dto.maxUsers === undefined) {
        existing.maxUsers = PLAN_DEFAULT_QUOTAS[dto.planName] ?? existing.maxUsers;
      }
    }
    if (dto.maxUsers !== undefined) existing.maxUsers = Number(dto.maxUsers);
    if (dto.billingCycle !== undefined) existing.billingCycle = dto.billingCycle;
    if (dto.annualAmount !== undefined) {
      existing.annualAmount = Number(dto.annualAmount).toFixed(2);
    }
    if (dto.subscriptionStartDate !== undefined) {
      existing.subscriptionStartDate = dto.subscriptionStartDate;
    }
    if (dto.subscriptionEndDate !== undefined) {
      existing.subscriptionEndDate = dto.subscriptionEndDate;
    }
    if (dto.paymentStatus !== undefined) {
      existing.paymentStatus = dto.paymentStatus;
    }
    if (dto.autoSuspendOnExpiry !== undefined) {
      existing.autoSuspendOnExpiry = dto.autoSuspendOnExpiry;
    }

    await this.universityRepository.save(existing);

    await this.auditService.log({
      universityId: existing.id,
      userId: actor.userId,
      action: AuditAction.UPDATE,
      tableName: TABLE_NAMES.UNIVERSITIES,
      recordId: existing.id,
      oldValues,
      newValues: {
        event: 'SUBSCRIPTION_UPDATED',
        actionType: 'SUBSCRIPTION_UPDATED',
        targetUserId: actor.userId,
        targetUserName: `${existing.name} (${existing.code})`,
        targetUserEmail: `${existing.slug}.erp.jaymurlidhargroup.co.in`,
        changedByUserId: actor.userId,
        changedByName: actor.fullName,
        changedByRole: actor.role,
        planName: existing.planName,
        maxUsers: existing.maxUsers,
        billingCycle: existing.billingCycle,
        annualAmount: Number(existing.annualAmount ?? 0),
        subscriptionStartDate: existing.subscriptionStartDate,
        subscriptionEndDate: existing.subscriptionEndDate,
        paymentStatus: existing.paymentStatus,
        autoSuspendOnExpiry: existing.autoSuspendOnExpiry,
      },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return this.getTenantWithStats(existing.id);
  }

  async recordSaasPayment(
    tenantId: number,
    dto: RecordSaasPaymentDto,
    actor: AuthenticatedUser,
    meta?: RequestMeta,
  ): Promise<{ tenant: SuperAdminTenantItem; invoice: SaasInvoiceItem }> {
    const existing = await this.universityRepository.findOne({
      where: { id: tenantId },
    });
    if (!existing) {
      throw new NotFoundException(`University #${tenantId} not found`);
    }

    const savedInvoice = await this.dataSource.transaction(async (manager) => {
      const uniRepo = manager.getRepository(University);
      const invoiceRepo = manager.getRepository(SaasInvoice);
      const todayIso = new Date().toISOString().slice(0, 10);

      const nextPlan = dto.planName ?? existing.planName ?? SubscriptionPlan.PRO;
      const nextCycle =
        dto.billingCycle ?? existing.billingCycle ?? BillingCycle.ANNUAL;
      const nextMaxUsers =
        dto.maxUsers !== undefined
          ? Number(dto.maxUsers)
          : dto.planName !== undefined
            ? PLAN_DEFAULT_QUOTAS[nextPlan] ?? existing.maxUsers
            : existing.maxUsers;
      const amountNum = Number(dto.amount ?? 0);
      const nextAnnualAmount =
        dto.annualAmount !== undefined
          ? Number(dto.annualAmount)
          : amountNum > 0
            ? amountNum
            : Number(existing.annualAmount ?? 0);
      const nextStatus =
        dto.paymentStatus ??
        (amountNum > 0
          ? SubscriptionPaymentStatus.PAID
          : SubscriptionPaymentStatus.TRIAL);

      if (
        amountNum > 0 &&
        nextStatus === SubscriptionPaymentStatus.PAID &&
        nextPlan === SubscriptionPlan.TRIAL
      ) {
        throw new BadRequestException(
          'Cannot record a PAID invoice on the TRIAL plan. Select STARTER, PRO, or ENTERPRISE for paid subscriptions.',
        );
      }

      const rawUtr = dto.transactionReference?.trim() ?? '';
      const cleanUtr =
        !rawUtr ||
        rawUtr === '0' ||
        rawUtr.toLowerCase() === 'null' ||
        rawUtr.toLowerCase() === 'undefined'
          ? nextStatus === SubscriptionPaymentStatus.PAID
            ? 'DIRECT / CASH'
            : null
          : rawUtr;

      const periodStart =
        dto.periodStart ?? existing.subscriptionStartDate ?? todayIso;
      let periodEnd = dto.periodEnd ?? existing.subscriptionEndDate;
      if (dto.extendMonths && dto.extendMonths > 0) {
        periodEnd = addMonthsToIsoDate(
          existing.subscriptionEndDate ?? periodStart,
          dto.extendMonths,
        );
      } else if (!periodEnd) {
        periodEnd = addMonthsToIsoDate(
          periodStart,
          nextCycle === BillingCycle.MONTHLY ? 1 : 12,
        );
      }

      const snapshotCycle = this.deriveBillingCycleLabel(
        periodStart,
        periodEnd,
        nextCycle,
      );

      const invoiceNumber = await this.generateNextInvoiceNumber(manager);
      const invoice = await invoiceRepo.save(
        invoiceRepo.create({
          universityId: existing.id,
          invoiceNumber,
          planName: nextPlan,
          maxUsers: nextMaxUsers,
          billingCycle: snapshotCycle,
          amount: amountNum.toFixed(2),
          paymentStatus: nextStatus,
          paymentMethod: dto.paymentMethod?.trim() || 'Bank Transfer / UPI',
          transactionReference: cleanUtr,
          paidAt:
            nextStatus === SubscriptionPaymentStatus.PAID ? new Date() : null,
          periodStart,
          periodEnd,
          notes: dto.notes?.trim() || null,
          recordedByUserId: actor.userId,
        }),
      );

      existing.planName = nextPlan;
      existing.maxUsers = nextMaxUsers;
      existing.billingCycle =
        snapshotCycle === BillingCycle.MONTHLY ||
        snapshotCycle === BillingCycle.ANNUAL ||
        snapshotCycle === BillingCycle.CUSTOM
          ? (snapshotCycle as BillingCycle)
          : BillingCycle.CUSTOM;
      existing.annualAmount = nextAnnualAmount.toFixed(2);
      existing.subscriptionStartDate = periodStart;
      existing.subscriptionEndDate = periodEnd;
      existing.paymentStatus = nextStatus;
      if (dto.autoSuspendOnExpiry !== undefined) {
        existing.autoSuspendOnExpiry = dto.autoSuspendOnExpiry;
      }
      if (
        dto.reactivateIfSuspended !== false &&
        nextStatus === SubscriptionPaymentStatus.PAID &&
        !existing.isActive
      ) {
        existing.isActive = true;
      }

      await uniRepo.save(existing);

      await this.auditService.log(
        {
          universityId: existing.id,
          userId: actor.userId,
          action: AuditAction.CREATE,
          tableName: TABLE_NAMES.SAAS_INVOICES,
          recordId: invoice.id,
          newValues: {
            event: 'PAYMENT_RECORDED',
            actionType: 'PAYMENT_RECORDED',
            invoiceNumber: invoice.invoiceNumber,
            amount: Number(invoice.amount),
            planName: invoice.planName,
            billingCycle: invoice.billingCycle,
            paymentStatus: invoice.paymentStatus,
            periodStart,
            periodEnd,
            targetUserId: actor.userId,
            targetUserName: `${existing.name} (${existing.code})`,
            targetUserEmail: `${existing.slug}.erp.jaymurlidhargroup.co.in`,
            changedByUserId: actor.userId,
            changedByName: actor.fullName,
            changedByRole: actor.role,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
        },
        manager,
      );

      return invoice;
    });

    const tenant = await this.getTenantWithStats(tenantId);
    return {
      tenant,
      invoice: this.toInvoiceItem(savedInvoice),
    };
  }

  async generateInvoicePdfBuffer(
    tenantId: number,
    invoiceId: number,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const [university, invoice] = await Promise.all([
      this.universityRepository.findOne({ where: { id: tenantId } }),
      this.dataSource.getRepository(SaasInvoice).findOne({
        where: { id: invoiceId, universityId: tenantId },
      }),
    ]);

    if (!university) {
      throw new NotFoundException(`University #${tenantId} not found`);
    }
    if (!invoice) {
      throw new NotFoundException(
        `Invoice #${invoiceId} was not found for ${university.code}`,
      );
    }

    const buffer = await this.invoicePdfService.generateReceiptBuffer(
      university,
      invoice,
    );
    return {
      buffer,
      filename: `${invoice.invoiceNumber}_${university.code}.pdf`,
    };
  }

  toTenantContext(u: University): TenantContext {
    return toPublicBranding(u);
  }
}
