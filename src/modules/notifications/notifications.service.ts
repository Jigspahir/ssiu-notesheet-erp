import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { AccessScope, RoleCode } from '../../common/enums';
import { AuthenticatedUser } from '../../common/interfaces';
import { getDefaultAccessScopeForRole } from '../../common/utils';
import { Department, Notification, User } from '../core/entities';

export interface NotificationDtoItem {
  id: number;
  userId: number;
  type: string;
  title: string;
  message: string;
  targetUrl: string | null;
  isRead: boolean;
  createdAt: Date;
}

export interface NotificationsFeedResponse {
  notifications: NotificationDtoItem[];
  unreadCount: number;
  unread_count: number;
}

export interface NotifyUsersInput {
  universityId: number;
  userIds: number[];
  excludeUserId?: number;
  type: string;
  title: string;
  message: string;
  targetUrl?: string | null;
}

export interface NotifyStepRecipientsInput {
  universityId: number;
  targetRole: RoleCode;
  departmentId: number;
  instituteId?: number | null;
  excludeUserId?: number;
  type: string;
  title: string;
  message: string;
  targetUrl?: string | null;
}

function toDtoItem(n: Notification): NotificationDtoItem {
  return {
    id: n.id,
    userId: n.userId,
    type: n.type,
    title: n.title,
    message: n.message,
    targetUrl: n.targetUrl ?? null,
    isRead: Boolean(n.isRead),
    createdAt: n.createdAt,
  };
}

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private schemaReady = false;
  private schemaInitPromise: Promise<void> | null = null;

  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,
    private readonly dataSource: DataSource,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.ensureNotificationsTable().catch((err: unknown) => {
      this.logger.warn(
        `Non-fatal notifications schema check warning: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
  }

  private async ensureNotificationsTable(): Promise<void> {
    if (this.schemaReady) return;
    if (this.schemaInitPromise) return this.schemaInitPromise;

    this.schemaInitPromise = (async () => {
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS \`${TABLE_NAMES.NOTIFICATIONS}\` (
          \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
          \`university_id\` INT UNSIGNED NULL,
          \`user_id\` INT UNSIGNED NOT NULL,
          \`type\` VARCHAR(64) NOT NULL,
          \`title\` VARCHAR(180) NOT NULL,
          \`message\` VARCHAR(600) NOT NULL,
          \`target_url\` VARCHAR(255) NULL,
          \`is_read\` TINYINT(1) NOT NULL DEFAULT 0,
          \`created_at\` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
          PRIMARY KEY (\`id\`),
          KEY \`IDX_notifications_user_read_created\` (\`user_id\`, \`is_read\`, \`created_at\`),
          KEY \`IDX_notifications_user_created\` (\`user_id\`, \`created_at\`),
          KEY \`IDX_notifications_university_id\` (\`university_id\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      this.schemaReady = true;
    })().finally(() => {
      this.schemaInitPromise = null;
    });

    return this.schemaInitPromise;
  }

  async getMyNotifications(
    actor: AuthenticatedUser,
    limit = 30,
  ): Promise<NotificationsFeedResponse> {
    await this.ensureNotificationsTable();

    const safeLimit = Math.min(Math.max(1, Number(limit) || 30), 100);
    const [items, unreadCount] = await Promise.all([
      this.notificationRepository.find({
        where: { userId: actor.userId, universityId: actor.universityId },
        order: { createdAt: 'DESC', id: 'DESC' },
        take: safeLimit,
      }),
      this.notificationRepository.count({
        where: {
          userId: actor.userId,
          universityId: actor.universityId,
          isRead: false,
        },
      }),
    ]);

    return {
      notifications: items.map(toDtoItem),
      unreadCount,
      unread_count: unreadCount,
    };
  }

  async markAsRead(
    id: number,
    actor: AuthenticatedUser,
  ): Promise<{ id: number; isRead: boolean; unreadCount: number; unread_count: number }> {
    await this.ensureNotificationsTable();

    await this.notificationRepository.update(
      {
        id,
        userId: actor.userId,
        universityId: actor.universityId,
        isRead: false,
      },
      { isRead: true },
    );

    const unreadCount = await this.notificationRepository.count({
      where: {
        userId: actor.userId,
        universityId: actor.universityId,
        isRead: false,
      },
    });

    return {
      id,
      isRead: true,
      unreadCount,
      unread_count: unreadCount,
    };
  }

  async markAllAsRead(
    actor: AuthenticatedUser,
  ): Promise<{ updatedCount: number; unreadCount: number; unread_count: number }> {
    await this.ensureNotificationsTable();

    const result = await this.notificationRepository.update(
      {
        userId: actor.userId,
        universityId: actor.universityId,
        isRead: false,
      },
      { isRead: true },
    );

    return {
      updatedCount: result.affected ?? 0,
      unreadCount: 0,
      unread_count: 0,
    };
  }

  async notifyUsers(input: NotifyUsersInput): Promise<void> {
    try {
      await this.ensureNotificationsTable();

      const uniqueIds = Array.from(
        new Set(
          input.userIds.filter(
            (id) =>
              Number.isInteger(id) &&
              id > 0 &&
              id !== input.excludeUserId,
          ),
        ),
      );

      if (uniqueIds.length === 0) return;

      const title = input.title.trim().slice(0, 180) || 'Update';
      const message = input.message.trim().slice(0, 600);
      const type = input.type.trim().slice(0, 64) || 'INFO';
      const targetUrl = input.targetUrl ? input.targetUrl.slice(0, 255) : null;

      const entities = uniqueIds.map((userId) =>
        this.notificationRepository.create({
          universityId: input.universityId,
          userId,
          type,
          title,
          message,
          targetUrl,
          isRead: false,
        }),
      );

      await this.notificationRepository.save(entities);
    } catch (err: unknown) {
      this.logger.error(
        `Non-fatal notification save failure (${input.type}): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  async notifyNotesheetStepRecipients(
    input: NotifyStepRecipientsInput,
  ): Promise<void> {
    try {
      const candidates = await this.userRepository
        .createQueryBuilder('u')
        .innerJoinAndSelect('u.role', 'role')
        .where('u.universityId = :universityId', {
          universityId: input.universityId,
        })
        .andWhere('u.isActive = :isActive', { isActive: true })
        .andWhere('role.code = :roleCode', { roleCode: input.targetRole })
        .getMany();

      if (candidates.length === 0) return;

      let effectiveInstituteId = input.instituteId ?? null;
      if (!effectiveInstituteId) {
        const dept = await this.departmentRepository.findOne({
          where: { id: input.departmentId, universityId: input.universityId },
          select: ['id', 'parentId', 'type'],
        });
        if (dept) {
          effectiveInstituteId =
            dept.type === 'INSTITUTE' ? dept.id : dept.parentId ?? null;
        }
      }

      const matchedIds = candidates
        .filter((u) => {
          const scope =
            u.accessScope ?? getDefaultAccessScopeForRole(input.targetRole);
          if (
            scope === AccessScope.ALL_UNIVERSITY ||
            scope === AccessScope.ALL_ACADEMIC
          ) {
            return true;
          }
          if (scope === AccessScope.INSTITUTE) {
            const userInst = u.instituteId ?? u.departmentId;
            return (
              (effectiveInstituteId !== null &&
                userInst === effectiveInstituteId) ||
              u.departmentId === input.departmentId
            );
          }
          if (scope === AccessScope.DEPARTMENT) {
            return u.departmentId === input.departmentId;
          }
          if (scope === AccessScope.OFFICE_BRANCH) {
            return (
              u.officeId === input.departmentId ||
              u.departmentId === input.departmentId
            );
          }
          return true;
        })
        .map((u) => u.id);

      await this.notifyUsers({
        universityId: input.universityId,
        userIds: matchedIds,
        excludeUserId: input.excludeUserId,
        type: input.type,
        title: input.title,
        message: input.message,
        targetUrl: input.targetUrl,
      });
    } catch (err: unknown) {
      this.logger.error(
        `Non-fatal recipient lookup failure (${input.targetRole}): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
