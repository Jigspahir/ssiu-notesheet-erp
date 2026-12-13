import { apiRequest } from '../../../services/api-client';
import type {
  AccessScope,
  DepartmentType,
  NotesheetAction,
  NotesheetStatus,
  PaginatedResponse,
  RoleCode,
  UserModulePermissions,
} from '../../../types/notesheet.types';

export interface AdminRoleOption {
  id: number;
  code: RoleCode;
  name: string;
  description: string | null;
  hierarchyLevel: number;
}

export interface AdminDepartmentRecord {
  id: number;
  universityId: number;
  parentId: number | null;
  parent?: { id: number; code: string; name: string } | null;
  code: string;
  name: string;
  type: DepartmentType;
  isActive: boolean;
  allowDirectRegistrar?: boolean;
}

export interface AdminUserOrgUnit {
  id: number;
  code: string;
  name: string;
  type: DepartmentType;
}

export interface AdminUser {
  id: number;
  universityId: number;
  roleId: number;
  instituteId: number | null;
  departmentId: number | null;
  officeId: number | null;
  accessScope: AccessScope;
  permissions: UserModulePermissions;
  assignmentEffectiveFrom: string | null;
  canViewPriorHistory: boolean;
  canRouteDirectRegistrar: boolean;
  employeeCode: string | null;
  enrollmentNo: string | null;
  fullName: string;
  email: string;
  designation: string | null;
  program: string | null;
  phone: string | null;
  mobileNumber: string | null;
  photoUrl: string | null;
  gender: string | null;
  bloodGroup: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  role: {
    id: number;
    code: RoleCode;
    name: string;
    hierarchyLevel: number;
  } | null;
  institute: AdminUserOrgUnit | null;
  department: AdminUserOrgUnit | null;
  office: AdminUserOrgUnit | null;
}

export interface AdminAuditLogRecord {
  id: number;
  universityId: number | null;
  actorUserId: number | null;
  action: string;
  entityName: string;
  entityId: string;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  actorUser: {
    id: number;
    fullName: string;
    email: string;
    roleCode: RoleCode | null;
  } | null;
}

export interface AdminHistoryChangeField {
  field: string;
  label: string;
  before: string | number | boolean | null;
  after: string | number | boolean | null;
}

export interface AdminNotesheetHistoryRecord {
  id: number;
  notesheetId: number;
  action: NotesheetAction;
  fromRole: RoleCode | null;
  toRole: RoleCode | null;
  version: number;
  remarks: string | null;
  changeSummary: {
    previousVersion: number;
    newVersion: number;
    changedFields: AdminHistoryChangeField[];
  } | null;
  signatureReference: string | null;
  actedBy: number;
  actedAt: string;
  notesheet: {
    id: number;
    outwardNumber: string | null;
    inwardNumber: string | null;
    subject: string;
    status: NotesheetStatus;
  } | null;
  actedByUser: {
    id: number;
    fullName: string;
    email: string;
    roleCode: RoleCode | null;
  } | null;
}

export interface AdminSystemInfo {
  university: {
    id: number;
    code: string;
    name: string;
    shortName: string | null;
    domain: string | null;
    address: string | null;
    isActive: boolean;
  } | null;
  counts: {
    totalUsers: number;
    activeUsers: number;
    totalDepartments: number;
    totalNotesheets: number;
    totalAuditLogs: number;
    totalHistoryEvents: number;
  };
  configuration: {
    workflowOrder: RoleCode[];
    databaseSslEnabled: boolean;
    corsOrigin: string;
    jwtExpiresIn: string;
    maxAttachmentSizeMb: number;
  };
}

export interface CreateAdminUserPayload {
  fullName: string;
  email: string;
  password: string;
  roleId: number;
  instituteId?: number | null;
  departmentId?: number | null;
  officeId?: number | null;
  accessScope?: AccessScope;
  permissions?: UserModulePermissions;
  employeeCode?: string | null;
  enrollmentNo?: string | null;
  designation?: string | null;
  program?: string | null;
  phone?: string | null;
  mobileNumber?: string | null;
  photoUrl?: string | null;
  gender?: string | null;
  bloodGroup?: string | null;
  isActive?: boolean;
  canViewPriorHistory?: boolean;
  canRouteDirectRegistrar?: boolean;
}

export interface UpdateAdminUserPayload {
  fullName?: string;
  email?: string;
  roleId?: number;
  instituteId?: number | null;
  departmentId?: number | null;
  officeId?: number | null;
  accessScope?: AccessScope;
  permissions?: UserModulePermissions;
  employeeCode?: string | null;
  enrollmentNo?: string | null;
  designation?: string | null;
  program?: string | null;
  phone?: string | null;
  mobileNumber?: string | null;
  photoUrl?: string | null;
  gender?: string | null;
  bloodGroup?: string | null;
  isActive?: boolean;
  canViewPriorHistory?: boolean;
  canRouteDirectRegistrar?: boolean;
  resetEffectiveFrom?: boolean;
  assignmentReason?: string | null;
  password?: string;
}

export interface AdminUserAssignmentHistoryRecord {
  id: number;
  userId: number;
  oldRoleCode: RoleCode | null;
  newRoleCode: RoleCode | null;
  oldAccessScope: AccessScope | null;
  newAccessScope: AccessScope | null;
  oldInstituteId: number | null;
  newInstituteId: number | null;
  oldDepartmentId: number | null;
  newDepartmentId: number | null;
  oldOfficeId: number | null;
  newOfficeId: number | null;
  effectiveFrom: string;
  reason: string | null;
  createdAt: string;
  changedByUser?: {
    id: number;
    fullName: string;
    email: string;
  } | null;
}

export interface CreateAdminDepartmentPayload {
  code: string;
  name: string;
  type?: DepartmentType;
  parentId?: number | null;
  isActive?: boolean;
  allowDirectRegistrar?: boolean;
}

export interface UpdateAdminDepartmentPayload {
  code?: string;
  name?: string;
  type?: DepartmentType;
  parentId?: number | null;
  isActive?: boolean;
  allowDirectRegistrar?: boolean;
}

export type ActivityReportCategory =
  | 'LOGIN'
  | 'ADMIN_ACTION'
  | 'NOTESHEET_CHANGE';

export interface AdminUserLoginSummaryRow {
  userId: number;
  fullName: string;
  email: string;
  employeeCode: string | null;
  roleCode: RoleCode | null;
  roleName: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  isActive: boolean;
  totalLogins: number;
  lastLoginAt: string | null;
  totalChangesLogged: number;
}

export interface AdminActivityFeedRow {
  id: string;
  source: 'audit_logs' | 'notesheet_history';
  timestamp: string;
  actorUserId: number | null;
  actorName: string;
  actorEmail: string | null;
  actorRole: RoleCode | null;
  category: ActivityReportCategory;
  action: string;
  targetLabel: string;
  details: string;
  notesheetId: number | null;
  outwardNumber: string | null;
  ipAddress: string | null;
}

export interface AdminActivityReportResult {
  filters: {
    fromDate: string | null;
    toDate: string | null;
    userId: number | null;
    roleCode: RoleCode | null;
    actionType: 'ALL' | ActivityReportCategory;
    search: string | null;
  };
  kpis: {
    totalLoginsInPeriod: number;
    activeUsersLoggedIn: number;
    totalChangesLogged: number;
    topActiveUser: {
      userId: number;
      fullName: string;
      email: string;
      roleCode: RoleCode | null;
      activityCount: number;
      loginCount: number;
      changeCount: number;
    } | null;
  };
  userLoginSummary: AdminUserLoginSummaryRow[];
  activityFeed: AdminActivityFeedRow[];
}

export interface AdminActivityReportParams {
  fromDate?: string;
  toDate?: string;
  userId?: number;
  roleCode?: RoleCode;
  actionType?: 'ALL' | ActivityReportCategory;
  search?: string;
  limit?: number;
}

export type AdminProfileChangeRequestCategory =
  | 'PERSONAL_DETAILS'
  | 'ORGANIZATIONAL_UNIT'
  | 'ROLE_SCOPE'
  | 'CONTACT_INFO'
  | 'OTHER';

export type AdminProfileChangeRequestStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'REJECTED';

export interface AdminProfileChangeRequest {
  id: number;
  ticketCode: string;
  universityId: number;
  userId: number;
  requestCategory: string;
  requestedDetails: string | null;
  reason: string | null;
  status: AdminProfileChangeRequestStatus;
  assignedToUserId: number | null;
  assignedToUser?: {
    id: number;
    fullName: string;
    email: string;
  } | null;
  resolutionNote: string | null;
  adminNotes: string | null;
  reviewedBy: number | null;
  assignedAt: string | null;
  reviewedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  user: AdminUser;
  reviewedByUser?: {
    id: number;
    fullName: string;
    email: string;
  } | null;
}

export interface AdminItMemberWorkRow {
  assigneeUserId: number | null;
  fullName: string;
  email: string | null;
  roleCode: RoleCode | null;
  totalAssigned: number;
  openCount: number;
  inProgressCount: number;
  resolvedCount: number;
  rejectedCount: number;
  avgResolutionHours: number | null;
  byCategory: Record<AdminProfileChangeRequestCategory, number>;
}

export interface AdminTicketsWorkReportResult {
  filters: {
    fromDate: string | null;
    toDate: string | null;
    assignedToUserId: number | null;
    category: string | null;
  };
  kpis: {
    totalTickets: number;
    openTickets: number;
    inProgressTickets: number;
    resolvedTickets: number;
    rejectedTickets: number;
    unassignedTickets: number;
    avgResolutionHours: number | null;
  };
  memberSummary: AdminItMemberWorkRow[];
  categoryBreakdown: Array<{
    category: string;
    total: number;
    resolved: number;
    pending: number;
  }>;
}

export interface AdminOverviewResult {
  roles: AdminRoleOption[];
  departments: AdminDepartmentRecord[];
  users: PaginatedResponse<AdminUser>;
  systemInfo: AdminSystemInfo;
}

export const adminApi = {
  getOverview(): Promise<AdminOverviewResult> {
    return apiRequest<AdminOverviewResult>('/admin/overview');
  },

  listUsers(params: {
    search?: string;
    roleId?: number;
    departmentId?: number;
    isActive?: boolean;
    page?: number;
    limit?: number;
  } = {}): Promise<PaginatedResponse<AdminUser>> {
    return apiRequest<PaginatedResponse<AdminUser>>('/admin/users', {
      query: { ...params },
    });
  },

  createUser(payload: CreateAdminUserPayload): Promise<AdminUser> {
    return apiRequest<AdminUser>('/admin/users', {
      method: 'POST',
      body: payload,
    });
  },

  updateUser(id: number, payload: UpdateAdminUserPayload): Promise<AdminUser> {
    return apiRequest<AdminUser>(`/admin/users/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  listUserAssignmentHistory(
    id: number,
  ): Promise<AdminUserAssignmentHistoryRecord[]> {
    return apiRequest<AdminUserAssignmentHistoryRecord[]>(
      `/admin/users/${id}/assignment-history`,
    );
  },

  listRoles(): Promise<AdminRoleOption[]> {
    return apiRequest<AdminRoleOption[]>('/admin/roles');
  },

  listDepartments(params: {
    type?: DepartmentType;
    isActive?: boolean;
    search?: string;
  } = {}): Promise<AdminDepartmentRecord[]> {
    return apiRequest<AdminDepartmentRecord[]>('/admin/org-units', {
      query: { ...params },
    });
  },

  createDepartment(
    payload: CreateAdminDepartmentPayload,
  ): Promise<AdminDepartmentRecord> {
    return apiRequest<AdminDepartmentRecord>('/admin/org-units', {
      method: 'POST',
      body: payload,
    });
  },

  updateDepartment(
    id: number,
    payload: UpdateAdminDepartmentPayload,
  ): Promise<AdminDepartmentRecord> {
    return apiRequest<AdminDepartmentRecord>(`/admin/org-units/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  listAuditLogs(params: {
    search?: string;
    userId?: number;
    action?: string;
    entityName?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<PaginatedResponse<AdminAuditLogRecord>> {
    return apiRequest<PaginatedResponse<AdminAuditLogRecord>>(
      '/admin/audit-logs',
      { query: { ...params } },
    );
  },

  listNotesheetHistory(params: {
    search?: string;
    userId?: number;
    action?: string;
    outwardNumber?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<PaginatedResponse<AdminNotesheetHistoryRecord>> {
    return apiRequest<PaginatedResponse<AdminNotesheetHistoryRecord>>(
      '/admin/notesheet-history',
      { query: { ...params } },
    );
  },

  getSystemInfo(): Promise<AdminSystemInfo> {
    return apiRequest<AdminSystemInfo>('/admin/system-info');
  },

  listProfileChangeRequests(params: {
    status?: AdminProfileChangeRequestStatus;
    category?: AdminProfileChangeRequestCategory;
    assignedToUserId?: number;
    fromDate?: string;
    toDate?: string;
    search?: string;
  } = {}): Promise<AdminProfileChangeRequest[]> {
    return apiRequest<AdminProfileChangeRequest[]>(
      '/admin/profile-change-requests',
      { query: { ...params } },
    );
  },

  updateProfileChangeRequest(
    id: number,
    payload: {
      status?: AdminProfileChangeRequestStatus;
      assignedToUserId?: number | null;
      resolutionNote?: string | null;
      adminNotes?: string | null;
    },
  ): Promise<AdminProfileChangeRequest> {
    return apiRequest<AdminProfileChangeRequest>(
      `/admin/profile-change-requests/${id}`,
      {
        method: 'PATCH',
        body: payload,
      },
    );
  },

  getTicketsWorkReport(params: {
    fromDate?: string;
    toDate?: string;
    assignedToUserId?: number;
    category?: AdminProfileChangeRequestCategory;
  } = {}): Promise<AdminTicketsWorkReportResult> {
    return apiRequest<AdminTicketsWorkReportResult>(
      '/admin/tickets/work-report',
      { query: { ...params } },
    );
  },

  getActivityReport(
    params: AdminActivityReportParams = {},
  ): Promise<AdminActivityReportResult> {
    return apiRequest<AdminActivityReportResult>('/admin/reports/activity', {
      query: { ...params },
    });
  },
};
