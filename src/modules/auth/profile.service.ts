import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import {
  AccessScope,
  AuditAction,
  DepartmentType,
  RoleCode,
  SequenceType,
} from '../../common/enums';
import { AuthenticatedUser, RequestMeta } from '../../common/interfaces';
import { getDefaultAccessScopeForRole } from '../../common/utils';
import { AuditService } from '../audit-logs';
import {
  Department,
  ProfileChangeRequest,
  ProfileChangeRequestCategory,
  ProfileChangeRequestStatus,
  User,
} from '../core/entities';
import { CreateProfileChangeRequestDto } from './dto/profile.dto';

export interface UserProfileUnitSummary {
  id: number;
  code: string;
  name: string;
  type: DepartmentType;
}

export interface MyProfileData {
  userId: number;
  fullName: string;
  email: string;
  employeeCode: string | null;
  enrollmentNo: string | null;
  designation: string | null;
  program: string | null;
  phone: string | null;
  mobileNumber: string | null;
  photoUrl: string | null;
  gender: string | null;
  bloodGroup: string | null;
  accessScope: AccessScope;
  assignmentEffectiveFrom: Date | null;
  isActive: boolean;
  lastLoginAt: Date | null;
  role: {
    id: number;
    code: RoleCode;
    name: string;
  } | null;
  university: {
    id: number;
    code: string;
    name: string;
  } | null;
  institute: UserProfileUnitSummary | null;
  department: UserProfileUnitSummary | null;
  office: UserProfileUnitSummary | null;
}

export interface MyProfileChangeRequestItem {
  id: number;
  ticketCode: string;
  requestCategory: string;
  requestedDetails: string | null;
  reason: string | null;
  status: ProfileChangeRequestStatus;
  assignedToUser: {
    id: number;
    fullName: string;
    email: string;
  } | null;
  resolutionNote: string | null;
  adminNotes: string | null;
  assignedAt: Date | null;
  resolvedAt: Date | null;
  reviewedAt: Date | null;
  createdAt: Date;
}

export interface MyProfileResponse {
  profile: MyProfileData;
  changeRequests: MyProfileChangeRequestItem[];
}

function toUnitSummary(unit: Department | null | undefined): UserProfileUnitSummary | null {
  return unit
    ? { id: unit.id, code: unit.code, name: unit.name, type: unit.type }
    : null;
}

function toChangeRequestItem(r: ProfileChangeRequest): MyProfileChangeRequestItem {
  return {
    id: r.id,
    ticketCode: r.ticketCode,
    requestCategory: r.requestCategory,
    requestedDetails: r.requestedDetails,
    reason: r.reason,
    status: r.status,
    assignedToUser: r.assignedToUser
      ? {
          id: r.assignedToUser.id,
          fullName: r.assignedToUser.fullName,
          email: r.assignedToUser.email,
        }
      : null,
    resolutionNote: r.resolutionNote ?? r.adminNotes ?? null,
    adminNotes: r.adminNotes ?? r.resolutionNote ?? null,
    assignedAt: r.assignedAt,
    resolvedAt: r.resolvedAt,
    reviewedAt: r.reviewedAt,
    createdAt: r.createdAt,
  };
}

@Injectable()
export class ProfileService implements OnModuleInit {
  private readonly logger = new Logger(ProfileService.name);
  private schemaReady = false;
  private schemaInitPromise: Promise<void> | null = null;

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(ProfileChangeRequest)
    private readonly changeRequestRepository: Repository<ProfileChangeRequest>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureProfileSchemaReady().catch((err: unknown) => {
      this.logger.warn(
        `Non-fatal startup profile schema check warning: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  private async ensureColumnExists(
    tableName: string,
    columnName: string,
    alterSql: string,
  ): Promise<void> {
    const rows = (await this.dataSource.query(
      `SELECT COUNT(*) AS cnt
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = ?
         AND COLUMN_NAME = ?`,
      [tableName, columnName],
    )) as Array<{ cnt: string | number }>;
    if (Number(rows[0]?.cnt ?? 0) === 0) {
      await this.dataSource.query(alterSql);
    }
  }

  private async ensureProfileSchemaReady(): Promise<void> {
    if (this.schemaReady) {
      return;
    }
    if (this.schemaInitPromise) {
      return this.schemaInitPromise;
    }

    this.schemaInitPromise = (async () => {
      // 1. Ensure nullable profile columns on users exist on any DB
      const userColumns: Array<[string, string]> = [
        [
          'mobile_number',
          `ALTER TABLE \`${TABLE_NAMES.USERS}\` ADD COLUMN \`mobile_number\` VARCHAR(30) NULL`,
        ],
        [
          'photo_url',
          `ALTER TABLE \`${TABLE_NAMES.USERS}\` ADD COLUMN \`photo_url\` VARCHAR(500) NULL`,
        ],
        [
          'enrollment_no',
          `ALTER TABLE \`${TABLE_NAMES.USERS}\` ADD COLUMN \`enrollment_no\` VARCHAR(50) NULL`,
        ],
        [
          'program',
          `ALTER TABLE \`${TABLE_NAMES.USERS}\` ADD COLUMN \`program\` VARCHAR(150) NULL`,
        ],
        [
          'gender',
          `ALTER TABLE \`${TABLE_NAMES.USERS}\` ADD COLUMN \`gender\` VARCHAR(30) NULL`,
        ],
        [
          'blood_group',
          `ALTER TABLE \`${TABLE_NAMES.USERS}\` ADD COLUMN \`blood_group\` VARCHAR(15) NULL`,
        ],
        [
          'can_view_prior_history',
          `ALTER TABLE \`${TABLE_NAMES.USERS}\` ADD COLUMN \`can_view_prior_history\` TINYINT(1) NOT NULL DEFAULT 0`,
        ],
        [
          'assignment_effective_from',
          `ALTER TABLE \`${TABLE_NAMES.USERS}\` ADD COLUMN \`assignment_effective_from\` DATETIME NULL`,
        ],
      ];

      for (const [col, sql] of userColumns) {
        await this.ensureColumnExists(TABLE_NAMES.USERS, col, sql).catch(
          (err: unknown) => {
            this.logger.warn(
              `Could not verify users.${col}: ${err instanceof Error ? err.message : String(err)}`,
            );
          },
        );
      }

      // 2. Ensure document_sequences supports TICKET sequence type
      const seqCol = (await this.dataSource.query(
        `SELECT COLUMN_TYPE
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = ?
           AND COLUMN_NAME = 'sequence_type'`,
        [TABLE_NAMES.DOCUMENT_SEQUENCES],
      )) as Array<{ COLUMN_TYPE?: string }>;
      const seqType = seqCol[0]?.COLUMN_TYPE ?? '';
      if (seqType && !seqType.includes('TICKET')) {
        await this.dataSource
          .query(
            `ALTER TABLE \`${TABLE_NAMES.DOCUMENT_SEQUENCES}\`
             MODIFY COLUMN \`sequence_type\` ENUM('OUTWARD', 'INWARD', 'TICKET') NOT NULL`,
          )
          .catch((err: unknown) => {
            this.logger.warn(
              `Could not alter document_sequences.sequence_type: ${err instanceof Error ? err.message : String(err)}`,
            );
          });
      }

      // 3. Ensure profile_change_requests table exists & has flexible columns
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\` (
          \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          \`university_id\` INT UNSIGNED NOT NULL,
          \`ticket_code\` VARCHAR(32) NOT NULL,
          \`user_id\` INT UNSIGNED NOT NULL,
          \`request_category\` VARCHAR(100) NOT NULL DEFAULT 'OTHER',
          \`requested_details\` TEXT NULL,
          \`reason\` TEXT NULL,
          \`status\` ENUM('OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'OPEN',
          \`assigned_to_user_id\` INT UNSIGNED NULL,
          \`resolution_note\` VARCHAR(500) NULL,
          \`admin_notes\` VARCHAR(500) NULL,
          \`reviewed_by\` INT UNSIGNED NULL,
          \`assigned_at\` DATETIME NULL,
          \`resolved_at\` DATETIME NULL,
          \`reviewed_at\` DATETIME NULL,
          \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
          \`updated_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
          PRIMARY KEY (\`id\`),
          UNIQUE KEY \`UQ_pcr_university_ticket_code\` (\`university_id\`, \`ticket_code\`),
          KEY \`IDX_pcr_university_user\` (\`university_id\`, \`user_id\`, \`created_at\`),
          KEY \`IDX_pcr_university_status\` (\`university_id\`, \`status\`, \`created_at\`),
          KEY \`IDX_pcr_university_assignee_status\` (\`university_id\`, \`assigned_to_user_id\`, \`status\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      const pcrColumns: Array<[string, string]> = [
        [
          'ticket_code',
          `ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\` ADD COLUMN \`ticket_code\` VARCHAR(32) NULL AFTER \`university_id\``,
        ],
        [
          'assigned_to_user_id',
          `ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\` ADD COLUMN \`assigned_to_user_id\` INT UNSIGNED NULL AFTER \`status\``,
        ],
        [
          'resolution_note',
          `ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\` ADD COLUMN \`resolution_note\` VARCHAR(500) NULL AFTER \`assigned_to_user_id\``,
        ],
        [
          'assigned_at',
          `ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\` ADD COLUMN \`assigned_at\` DATETIME NULL AFTER \`reviewed_by\``,
        ],
        [
          'resolved_at',
          `ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\` ADD COLUMN \`resolved_at\` DATETIME NULL AFTER \`assigned_at\``,
        ],
      ];

      for (const [col, sql] of pcrColumns) {
        await this.ensureColumnExists(
          TABLE_NAMES.PROFILE_CHANGE_REQUESTS,
          col,
          sql,
        ).catch((err: unknown) => {
          this.logger.warn(
            `Could not verify profile_change_requests.${col}: ${err instanceof Error ? err.message : String(err)}`,
          );
        });
      }

      // Ensure request_category is VARCHAR(100) and requested_details/reason are nullable
      const pcrMeta = (await this.dataSource.query(
        `SELECT COLUMN_NAME, DATA_TYPE, COLUMN_TYPE, IS_NULLABLE
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = ?
           AND COLUMN_NAME IN ('request_category', 'requested_details', 'reason', 'status')`,
        [TABLE_NAMES.PROFILE_CHANGE_REQUESTS],
      )) as Array<{
        COLUMN_NAME: string;
        DATA_TYPE: string;
        COLUMN_TYPE: string;
        IS_NULLABLE: string;
      }>;

      const byName = new Map(pcrMeta.map((m) => [m.COLUMN_NAME, m]));
      const catMeta = byName.get('request_category');
      const detailsMeta = byName.get('requested_details');
      const reasonMeta = byName.get('reason');
      if (
        catMeta?.DATA_TYPE === 'enum' ||
        detailsMeta?.IS_NULLABLE === 'NO' ||
        reasonMeta?.IS_NULLABLE === 'NO'
      ) {
        await this.dataSource
          .query(
            `ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
             MODIFY COLUMN \`request_category\` VARCHAR(100) NOT NULL DEFAULT 'OTHER',
             MODIFY COLUMN \`requested_details\` TEXT NULL,
             MODIFY COLUMN \`reason\` TEXT NULL`,
          )
          .catch((err: unknown) => {
            this.logger.warn(
              `Could not relax profile_change_requests columns: ${err instanceof Error ? err.message : String(err)}`,
            );
          });
      }

      const statusMeta = byName.get('status');
      if (statusMeta?.COLUMN_TYPE?.includes('PENDING')) {
        await this.dataSource
          .query(
            `ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
             MODIFY COLUMN \`status\` ENUM('PENDING', 'IN_REVIEW', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'OPEN'`,
          )
          .then(() =>
            this.dataSource.query(
              `UPDATE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
               SET \`status\` = CASE
                 WHEN \`status\` = 'PENDING' THEN 'OPEN'
                 WHEN \`status\` = 'IN_REVIEW' THEN 'IN_PROGRESS'
                 ELSE \`status\`
               END`,
            ),
          )
          .then(() =>
            this.dataSource.query(
              `ALTER TABLE \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
               MODIFY COLUMN \`status\` ENUM('OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED') NOT NULL DEFAULT 'OPEN'`,
            ),
          )
          .catch((err: unknown) => {
            this.logger.warn(
              `Could not migrate legacy ticket status values: ${err instanceof Error ? err.message : String(err)}`,
            );
          });
      }

      this.schemaReady = true;
    })().finally(() => {
      this.schemaInitPromise = null;
    });

    return this.schemaInitPromise;
  }

  private async generateNextTicketCode(
    manager: EntityManager,
    universityId: number,
  ): Promise<string> {
    const yearStr = String(new Date().getFullYear());
    const prefix = 'TKT';
    const likePattern = `TKT-${yearStr}-%`;

    try {
      const existingMaxRows = (await manager.query(
        `SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(\`ticket_code\`, '-', -1) AS UNSIGNED)), 0) AS max_num
         FROM \`${TABLE_NAMES.PROFILE_CHANGE_REQUESTS}\`
         WHERE \`university_id\` = ?
           AND \`ticket_code\` LIKE ?`,
        [universityId, likePattern],
      )) as Array<{ max_num: string | number }>;
      const maxExisting = Number(existingMaxRows[0]?.max_num ?? 0) || 0;

      await manager.query(
        `INSERT INTO \`${TABLE_NAMES.DOCUMENT_SEQUENCES}\`
           (\`university_id\`, \`sequence_type\`, \`prefix\`, \`year_month\`, \`last_number\`)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`last_number\` = GREATEST(\`last_number\`, ?)`,
        [
          universityId,
          SequenceType.TICKET,
          prefix,
          yearStr,
          maxExisting,
          maxExisting,
        ],
      );

      const rows = (await manager.query(
        `SELECT \`id\`, \`last_number\`
         FROM \`${TABLE_NAMES.DOCUMENT_SEQUENCES}\`
         WHERE \`university_id\` = ?
           AND \`sequence_type\` = ?
           AND \`prefix\` = ?
           AND \`year_month\` = ?
         FOR UPDATE`,
        [universityId, SequenceType.TICKET, prefix, yearStr],
      )) as Array<{ id: number; last_number: number }>;

      const row = rows[0];
      const nextNumber = Math.max(Number(row?.last_number ?? 0), maxExisting) + 1;

      if (row?.id) {
        await manager.query(
          `UPDATE \`${TABLE_NAMES.DOCUMENT_SEQUENCES}\`
           SET \`last_number\` = ?, \`updated_at\` = NOW(6)
           WHERE \`id\` = ?`,
          [nextNumber, row.id],
        );
      }

      return `TKT-${yearStr}-${String(nextNumber).padStart(4, '0')}`;
    } catch (err: unknown) {
      this.logger.warn(
        `Sequence generator fallback triggered for ticket_code: ${err instanceof Error ? err.message : String(err)}`,
      );
      const rand = Math.floor(1000 + Math.random() * 9000);
      return `TKT-${yearStr}-${Date.now().toString().slice(-4)}${rand}`;
    }
  }

  private async safeLogProfileAudit(
    actor: AuthenticatedUser,
    created: ProfileChangeRequest,
    meta?: RequestMeta,
  ): Promise<void> {
    try {
      await this.auditService.log({
        universityId: actor.universityId,
        userId: actor.userId,
        action: AuditAction.CREATE,
        tableName: TABLE_NAMES.PROFILE_CHANGE_REQUESTS,
        recordId: created.id,
        newValues: {
          ticketCode: created.ticketCode,
          userId: actor.userId,
          userEmail: actor.email,
          roleCode: actor.role,
          requestCategory: created.requestCategory,
          requestedDetails: created.requestedDetails,
          reason: created.reason,
          status: created.status,
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
      });
    } catch (err: unknown) {
      this.logger.error(
        `Non-fatal audit log failure for ticket ${created.ticketCode} (#${created.id}): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private isDuplicateTicketCodeError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const anyErr = err as { code?: string; errno?: number; message?: string };
    return (
      anyErr.code === 'ER_DUP_ENTRY' ||
      anyErr.errno === 1062 ||
      (typeof anyErr.message === 'string' &&
        anyErr.message.includes('Duplicate entry'))
    );
  }

  async listMyChangeRequests(
    actor: AuthenticatedUser,
  ): Promise<MyProfileChangeRequestItem[]> {
    await this.ensureProfileSchemaReady();
    const requests = await this.changeRequestRepository.find({
      where: { userId: actor.userId, universityId: actor.universityId },
      relations: { assignedToUser: true },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: 50,
    });

    return requests.map(toChangeRequestItem);
  }

  async getMyProfile(actor: AuthenticatedUser): Promise<MyProfileResponse> {
    await this.ensureProfileSchemaReady();
    const [user, changeRequests] = await Promise.all([
      this.userRepository.findOne({
        where: { id: actor.userId, universityId: actor.universityId },
        relations: {
          role: true,
          university: true,
          institute: true,
          department: true,
          office: true,
        },
      }),
      this.listMyChangeRequests(actor),
    ]);

    if (!user || !user.role) {
      throw new NotFoundException('User profile was not found');
    }

    return {
      profile: {
        userId: user.id,
        fullName: user.fullName,
        email: user.email,
        employeeCode: user.employeeCode,
        enrollmentNo: user.enrollmentNo,
        designation: user.designation,
        program: user.program,
        phone: user.phone,
        mobileNumber: user.mobileNumber ?? user.phone ?? null,
        photoUrl: user.photoUrl,
        gender: user.gender,
        bloodGroup: user.bloodGroup,
        accessScope: user.accessScope ?? getDefaultAccessScopeForRole(user.role.code),
        assignmentEffectiveFrom: user.assignmentEffectiveFrom ?? user.createdAt ?? null,
        isActive: user.isActive,
        lastLoginAt: user.lastLoginAt,
        role: {
          id: user.role.id,
          code: user.role.code,
          name: user.role.name,
        },
        university: user.university
          ? {
              id: user.university.id,
              code: user.university.code,
              name: user.university.name,
            }
          : null,
        institute: toUnitSummary(user.institute),
        department: toUnitSummary(user.department),
        office: toUnitSummary(user.office),
      },
      changeRequests,
    };
  }

  async createChangeRequest(
    actor: AuthenticatedUser,
    dto: CreateProfileChangeRequestDto,
    meta?: RequestMeta,
  ): Promise<MyProfileChangeRequestItem> {
    await this.ensureProfileSchemaReady();

    const rawCategory =
      dto.requestCategory ?? dto.category ?? dto.requestedField ?? '';
    const resolvedCategory =
      rawCategory.trim().slice(0, 100) || ProfileChangeRequestCategory.OTHER;
    const requestedDetails = dto.requestedDetails?.trim() || null;
    const reason = dto.reason?.trim() || null;

    let saved: ProfileChangeRequest | null = null;
    let lastError: unknown;

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        saved = await this.dataSource.transaction(async (manager) => {
          const repo = manager.getRepository(ProfileChangeRequest);
          const ticketCode =
            attempt === 0
              ? await this.generateNextTicketCode(manager, actor.universityId)
              : `TKT-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 90)}`;

          return repo.save(
            repo.create({
              universityId: actor.universityId,
              ticketCode,
              userId: actor.userId,
              requestCategory: resolvedCategory,
              requestedDetails,
              reason,
              status: ProfileChangeRequestStatus.OPEN,
            }),
          );
        });
        break;
      } catch (err: unknown) {
        lastError = err;
        if (this.isDuplicateTicketCodeError(err) && attempt < 4) {
          this.logger.warn(
            `Duplicate ticket_code on attempt ${attempt + 1}; retrying with fresh code.`,
          );
          continue;
        }
        this.logger.error(
          `Failed creating profile change request for user ${actor.userId}: ${err instanceof Error ? err.message : String(err)}`,
          err instanceof Error ? err.stack : undefined,
        );
        throw err;
      }
    }

    if (!saved) {
      throw lastError instanceof Error
        ? lastError
        : new Error('Unable to generate unique ticket code');
    }

    await this.safeLogProfileAudit(actor, saved, meta);

    return toChangeRequestItem(saved);
  }
}
