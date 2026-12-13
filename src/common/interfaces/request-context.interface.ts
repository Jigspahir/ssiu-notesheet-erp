import type { Request } from 'express';
import { RoleCode } from '../enums';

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
  departmentId: number | null;
  departmentCode?: string | null;
  departmentName?: string | null;
  email: string;
  fullName: string;
}

export interface TenantScope {
  universityId: number;
  departmentId: number | null;
  isUniversityWide: boolean;
  isSuperAdmin: boolean;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
  tenantScope?: TenantScope;
}

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}
