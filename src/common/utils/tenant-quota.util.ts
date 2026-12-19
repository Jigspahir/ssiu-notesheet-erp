import { ForbiddenException } from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';
import { TABLE_NAMES } from '../constants';

export interface TenantQuotaStatus {
  universityId: number;
  universityName: string;
  universityCode: string;
  planName: string;
  currentUsers: number;
  maxUsers: number;
  remainingSeats: number;
}

export interface SubscriptionExpiryMeta {
  daysUntilExpiry: number | null;
  isExpiringSoon: boolean;
  isExpired: boolean;
}

export async function getTenantUserQuotaStatus(
  executor: DataSource | EntityManager,
  universityId: number,
): Promise<TenantQuotaStatus> {
  const [uniRows, countRows] = await Promise.all([
    executor.query(
      `SELECT id, code, name, plan_name AS planName, max_users AS maxUsers
       FROM \`${TABLE_NAMES.UNIVERSITIES}\`
       WHERE id = ? AND deleted_at IS NULL
       LIMIT 1`,
      [universityId],
    ) as Promise<
      Array<{
        id: number;
        code: string;
        name: string;
        planName: string | null;
        maxUsers: number | string | null;
      }>
    >,
    executor.query(
      `SELECT COUNT(*) AS cnt
       FROM \`${TABLE_NAMES.USERS}\` u
       LEFT JOIN \`${TABLE_NAMES.ROLES}\` r ON r.id = u.role_id
       WHERE u.university_id = ?
         AND u.deleted_at IS NULL
         AND u.is_super_admin = 0
         AND (r.code IS NULL OR r.code != 'SUPER_ADMIN')
         AND UPPER(COALESCE(u.employee_code, '')) NOT LIKE 'JMG-SADM-%'`,
      [universityId],
    ) as Promise<Array<{ cnt: string | number }>>,
  ]);

  const uni = uniRows[0];
  const currentUsers = Number(countRows[0]?.cnt ?? 0);
  const maxUsers = Number(uni?.maxUsers ?? 1000);

  return {
    universityId,
    universityName: uni?.name ?? `University #${universityId}`,
    universityCode: uni?.code ?? 'UNIV',
    planName: uni?.planName ?? 'TRIAL',
    currentUsers,
    maxUsers,
    remainingSeats: Math.max(0, maxUsers - currentUsers),
  };
}

export async function assertTenantUserQuota(
  executor: DataSource | EntityManager,
  universityId: number,
  slotsToAdd = 1,
): Promise<TenantQuotaStatus> {
  const status = await getTenantUserQuotaStatus(executor, universityId);
  if (
    status.maxUsers > 0 &&
    status.currentUsers + slotsToAdd > status.maxUsers
  ) {
    throw new ForbiddenException(
      `Plan user quota limit reached for ${status.universityName} (${status.currentUsers} / ${status.maxUsers} users on ${status.planName} plan). Upgrade the university subscription quota to add more users.`,
    );
  }
  return status;
}

export function computeSubscriptionExpiryMeta(
  subscriptionEndDate: string | null | undefined,
): SubscriptionExpiryMeta {
  if (!subscriptionEndDate) {
    return {
      daysUntilExpiry: null,
      isExpiringSoon: false,
      isExpired: false,
    };
  }

  const normalized = String(subscriptionEndDate).slice(0, 10);
  const endMs = Date.parse(`${normalized}T23:59:59Z`);
  if (Number.isNaN(endMs)) {
    return {
      daysUntilExpiry: null,
      isExpiringSoon: false,
      isExpired: false,
    };
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayStartMs = Date.parse(`${todayStr}T00:00:00Z`);
  const diffDays = Math.floor((endMs - todayStartMs) / 86_400_000);

  return {
    daysUntilExpiry: diffDays,
    isExpiringSoon: diffDays >= 0 && diffDays <= 30,
    isExpired: diffDays < 0,
  };
}

export function addMonthsToIsoDate(
  baseIsoDate: string | null | undefined,
  months: number,
): string {
  const today = new Date().toISOString().slice(0, 10);
  const startStr =
    baseIsoDate && /^\d{4}-\d{2}-\d{2}/.test(baseIsoDate) && baseIsoDate > today
      ? baseIsoDate.slice(0, 10)
      : today;
  const date = new Date(`${startStr}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
}
