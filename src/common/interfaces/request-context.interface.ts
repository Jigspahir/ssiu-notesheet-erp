import type { Request } from 'express';
import { AccessScope, RoleCode } from '../enums';
import type { UserModulePermissions } from '../utils/permissions.util';

export interface JwtPayload {
  sub: number;
  role: RoleCode;
  universityId: number;
  departmentId: number | null;
  email: string;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedUser {
  userId: number;
  role: RoleCode;
  universityId: number;
  universityCode?: string | null;
  universityName?: string | null;
  instituteId?: number | null;
  instituteCode?: string | null;
  instituteName?: string | null;
  departmentId: number | null;
  departmentCode?: string | null;
  departmentName?: string | null;
  officeId?: number | null;
  officeCode?: string | null;
  officeName?: string | null;
  accessScope: AccessScope;
  permissions: UserModulePermissions;
  assignmentEffectiveFrom?: string | null;
  canViewPriorHistory?: boolean;
  canRouteDirectRegistrar?: boolean;
  email: string;
  fullName: string;
}

export interface TenantScope {
  universityId: number;
  accessScope: AccessScope;
  instituteId?: number | null;
  departmentId: number | null;
  officeId?: number | null;
  isUniversityWide: boolean;
  isSuperAdmin: boolean;
  assignmentEffectiveFrom?: Date | null;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
  tenantScope?: TenantScope;
}

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}
