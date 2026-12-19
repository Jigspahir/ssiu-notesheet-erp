import {
  apiRequest,
  buildApiUrl,
  getStoredToken,
  notifyUnauthorizedSession,
  type RequestOptions,
} from '../../../services/api-client';
import {
  cachedFetch,
  invalidateQueryCache,
} from '../../../utils/query-cache';
import { getActiveTenantSlug } from '../../../utils/tenant';
import type {
  AccessScope,
  BillingCycle,
  BulkCreateTenantUsersResponse,
  CreateTenantUserResponse,
  CredentialCsvRow,
  DepartmentType,
  ImpersonateTenantAdminResponse,
  NotesheetAction,
  NotesheetStatus,
  PaginatedResponse,
  ResetTenantUserPasswordResponse,
  RoleCode,
  SaasInvoiceItem,
  SeedDefaultStructureResponse,
  SubscriptionPaymentStatus,
  SubscriptionPlan,
  SuperAdminSecurityLogsResponse,
  SuperAdminTenantItem,
  SuperAdminTenantUsersResponse,
  TenantBillingResponse,
  TenantDomainProvisioningResult,
  TenantRolesAndUnitsResponse,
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
  menteeCount?: number;
  activeMenteeCount?: number;
  role: {
    id: number;
    code: RoleCode;
    name: string;
    hierarchyLevel: number;
  } | null;
  institute: AdminUserOrgUnit | null;
  department: AdminUserOrgUnit | null;
  office: AdminUserOrgUnit | null;
  credential?: CredentialCsvRow;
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
    staffTotal?: number;
    staffActive?: number;
    studentsTotal: number;
    studentsActive: number;
    totalStudents?: number;
    activeStudents?: number;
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
  password?: string;
  autoGeneratePassword?: boolean;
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
  autoGeneratePassword?: boolean;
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

export interface AdminSafeStudentMentor {
  id: number;
  fullName: string;
  email: string;
  designation: string | null;
  roleCode: RoleCode | null;
  roleName: string | null;
  departmentName: string | null;
  isActive?: boolean;
  menteeCount?: number;
  activeMenteeCount?: number;
}

export type AdminStudentMentorStatus =
  | 'ASSIGNED'
  | 'UNASSIGNED'
  | 'INACTIVE_MENTOR';

export interface AdminSafeStudent {
  id: number;
  universityId: number;
  fullName: string;
  enrollmentNo: string | null;
  email: string;
  phone: string | null;
  semester: number | null;
  batchYear: string | null;
  program: string | null;
  isActive: boolean;
  instituteId: number | null;
  departmentId: number | null;
  counselorId: number | null;
  mentorStatus?: AdminStudentMentorStatus;
  institute: {
    id: number;
    code: string;
    name: string;
    type: DepartmentType;
  } | null;
  department: {
    id: number;
    code: string;
    name: string;
    type: DepartmentType;
  } | null;
  mentor: AdminSafeStudentMentor | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  credential?: CredentialCsvRow;
}

export interface BulkStudentImportSummary {
  totalRows: number;
  createdCount: number;
  skippedCount: number;
  errorCount: number;
  createdCredentials?: CredentialCsvRow[];
  created: Array<{
    rowNumber: number;
    enrollmentNo: string;
    fullName: string;
    email: string;
  }>;
  skipped: Array<{
    rowNumber: number;
    enrollmentNo: string;
    email: string;
    reason: string;
  }>;
  errors: Array<{
    rowNumber: number;
    enrollmentNo: string;
    email: string;
    reason: string;
  }>;
}

export interface BulkUserImportSummary {
  totalRows: number;
  createdCount: number;
  skippedCount: number;
  errorCount: number;
  createdCredentials: CredentialCsvRow[];
  skipped: Array<{
    rowNumber: number;
    email: string;
    reason: string;
  }>;
  errors: Array<{
    rowNumber: number;
    email: string;
    reason: string;
  }>;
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

async function downloadAuthorizedFile(
  path: string,
  fallbackFilename: string,
  resourceLabel = 'file',
  query?: Record<string, string | number | boolean | null | undefined>,
): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(buildApiUrl(path, query), {
    headers: {
      'X-Tenant-Slug': getActiveTenantSlug(),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) {
    if (res.status === 401) {
      notifyUnauthorizedSession(path);
    }
    if (res.status === 403) {
      throw new Error(`Admin access is required to download ${resourceLabel}.`);
    }
    throw new Error(`Failed to download ${resourceLabel} (status ${res.status})`);
  }

  const disposition = res.headers.get('Content-Disposition') ?? '';
  const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);
  const filename = filenameMatch?.[1]?.trim() || fallbackFilename;

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function downloadAuthorizedCsv(
  path: string,
  fallbackFilename: string,
  query?: Record<string, string | number | boolean | null | undefined>,
): Promise<void> {
  return downloadAuthorizedFile(path, fallbackFilename, 'CSV', query);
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

  async createUser(payload: CreateAdminUserPayload): Promise<AdminUser> {
    const res = await apiRequest<AdminUser>('/admin/users', {
      method: 'POST',
      body: payload,
    });
    invalidateQueryCache([
      'admin:overview',
      'admin:student-mentors',
      'notesheets:co-initiators',
    ]);
    return res;
  },

  async updateUser(
    id: number,
    payload: UpdateAdminUserPayload,
  ): Promise<AdminUser> {
    const res = await apiRequest<AdminUser>(`/admin/users/${id}`, {
      method: 'PATCH',
      body: payload,
    });
    invalidateQueryCache([
      'admin:overview',
      'admin:student-mentors',
      'notesheets:co-initiators',
    ]);
    return res;
  },

  async bulkImportUsersCsv(file: File): Promise<BulkUserImportSummary> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiRequest<BulkUserImportSummary>(
      '/admin/users/bulk-import',
      {
        method: 'POST',
        body: formData,
      },
    );
    invalidateQueryCache([
      'admin:overview',
      'admin:student-mentors',
      'notesheets:co-initiators',
    ]);
    return res;
  },

  async bulkCreateUsersRows(
    rows: Array<{
      fullName: string;
      email: string;
      roleCode: string;
      employeeCode?: string;
      departmentCode?: string;
      designation?: string;
      password?: string;
    }>,
  ): Promise<BulkUserImportSummary> {
    const res = await apiRequest<BulkUserImportSummary>(
      '/admin/users/bulk-import',
      {
        method: 'POST',
        body: { rows },
      },
    );
    invalidateQueryCache([
      'admin:overview',
      'admin:student-mentors',
      'notesheets:co-initiators',
    ]);
    return res;
  },

  async downloadUsersTemplate(): Promise<void> {
    await downloadAuthorizedCsv(
      '/admin/users/template',
      'staff-users-import-template.csv',
    );
  },

  listUserAssignmentHistory(
    id: number,
  ): Promise<AdminUserAssignmentHistoryRecord[]> {
    return apiRequest<AdminUserAssignmentHistoryRecord[]>(
      `/admin/users/${id}/assignment-history`,
    );
  },

  listRoles(): Promise<AdminRoleOption[]> {
    return cachedFetch(
      'admin:roles',
      180_000,
      () => apiRequest<AdminRoleOption[]>('/admin/roles'),
      { persistSession: true },
    );
  },

  listDepartments(params: {
    type?: DepartmentType;
    isActive?: boolean;
    search?: string;
  } = {}): Promise<AdminDepartmentRecord[]> {
    const cacheKey = `admin:org-units:${params.type ?? 'ALL'}:${
      params.isActive === undefined ? 'ALL' : String(params.isActive)
    }:${params.search?.trim() ?? ''}`;
    return cachedFetch(
      cacheKey,
      180_000,
      () =>
        apiRequest<AdminDepartmentRecord[]>('/admin/org-units', {
          query: { ...params },
        }),
      { persistSession: true },
    );
  },

  async createDepartment(
    payload: CreateAdminDepartmentPayload,
  ): Promise<AdminDepartmentRecord> {
    const res = await apiRequest<AdminDepartmentRecord>('/admin/org-units', {
      method: 'POST',
      body: payload,
    });
    invalidateQueryCache([
      'admin:org-units',
      'admin:overview',
      'notesheets:departments',
    ]);
    return res;
  },

  async updateDepartment(
    id: number,
    payload: UpdateAdminDepartmentPayload,
  ): Promise<AdminDepartmentRecord> {
    const res = await apiRequest<AdminDepartmentRecord>(`/admin/org-units/${id}`, {
      method: 'PATCH',
      body: payload,
    });
    invalidateQueryCache([
      'admin:org-units',
      'admin:overview',
      'notesheets:departments',
    ]);
    return res;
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

  listTenants(
    options?: Pick<
      RequestOptions,
      | 'retries'
      | 'retryDelayMs'
      | 'attemptTimeoutMs'
      | 'slowThresholdMs'
      | 'onSlowRequest'
      | 'onRetrying'
    >,
  ): Promise<SuperAdminTenantItem[]> {
    return apiRequest<SuperAdminTenantItem[]>('/tenants', options);
  },

  async createTenant(payload: {
    slug: string;
    code: string;
    name: string;
    shortName?: string | null;
    tagline?: string | null;
    logoUrl?: string | null;
    domain?: string | null;
    address?: string | null;
    adminFullName: string;
    adminEmail: string;
    adminPassword: string;
    adminEmployeeCode?: string | null;
    defaultDepartmentName?: string | null;
    defaultDepartmentCode?: string | null;
    allowSelfPasswordChange?: boolean;
    seedStandardStructure?: boolean;
    planName?: SubscriptionPlan;
    maxUsers?: number;
    billingCycle?: BillingCycle;
    annualAmount?: number;
    subscriptionStartDate?: string | null;
    subscriptionEndDate?: string | null;
    paymentStatus?: SubscriptionPaymentStatus;
    autoSuspendOnExpiry?: boolean;
  }): Promise<SuperAdminTenantItem> {
    const res = await apiRequest<SuperAdminTenantItem>('/tenants', {
      method: 'POST',
      body: payload,
    });
    invalidateQueryCache(['admin:overview']);
    return res;
  },

  async updateTenant(
    id: number,
    payload: {
      slug?: string;
      code?: string;
      name?: string;
      shortName?: string | null;
      tagline?: string | null;
      logoUrl?: string | null;
      domain?: string | null;
      address?: string | null;
      allowSelfPasswordChange?: boolean;
      planName?: SubscriptionPlan;
      maxUsers?: number;
      billingCycle?: BillingCycle;
      annualAmount?: number;
      subscriptionStartDate?: string | null;
      subscriptionEndDate?: string | null;
      paymentStatus?: SubscriptionPaymentStatus;
      autoSuspendOnExpiry?: boolean;
      isActive?: boolean;
    },
  ): Promise<SuperAdminTenantItem> {
    const res = await apiRequest<SuperAdminTenantItem>(`/tenants/${id}`, {
      method: 'PATCH',
      body: payload,
    });
    invalidateQueryCache(['admin:overview']);
    return res;
  },

  seedTenantDefaultStructure(
    tenantId: number,
  ): Promise<SeedDefaultStructureResponse> {
    return apiRequest<SeedDefaultStructureResponse>(
      `/tenants/${tenantId}/seed-structure`,
      { method: 'POST' },
    );
  },

  getTenantBilling(tenantId: number): Promise<TenantBillingResponse> {
    return apiRequest<TenantBillingResponse>(`/tenants/${tenantId}/billing`, {
      attemptTimeoutMs: 15000,
    });
  },

  updateTenantSubscription(
    tenantId: number,
    payload: {
      planName?: SubscriptionPlan;
      maxUsers?: number;
      billingCycle?: BillingCycle;
      annualAmount?: number;
      subscriptionStartDate?: string | null;
      subscriptionEndDate?: string | null;
      paymentStatus?: SubscriptionPaymentStatus;
      autoSuspendOnExpiry?: boolean;
    },
  ): Promise<SuperAdminTenantItem> {
    return apiRequest<SuperAdminTenantItem>(
      `/tenants/${tenantId}/subscription`,
      {
        method: 'PATCH',
        body: payload,
      },
    );
  },

  recordSaasPayment(
    tenantId: number,
    payload: {
      amount: number;
      planName?: SubscriptionPlan;
      maxUsers?: number;
      billingCycle?: BillingCycle;
      annualAmount?: number;
      paymentStatus?: SubscriptionPaymentStatus;
      paymentMethod?: string | null;
      transactionReference?: string | null;
      periodStart?: string | null;
      periodEnd?: string | null;
      extendMonths?: number;
      notes?: string | null;
      autoSuspendOnExpiry?: boolean;
      reactivateIfSuspended?: boolean;
    },
  ): Promise<{ tenant: SuperAdminTenantItem; invoice: SaasInvoiceItem }> {
    return apiRequest<{ tenant: SuperAdminTenantItem; invoice: SaasInvoiceItem }>(
      `/tenants/${tenantId}/billing/payments`,
      {
        method: 'POST',
        body: payload,
      },
    );
  },

  downloadSaasInvoicePdf(
    tenantId: number,
    invoiceId: number,
    invoiceNumber: string,
  ): Promise<void> {
    return downloadAuthorizedFile(
      `/tenants/${tenantId}/billing/invoices/${invoiceId}/pdf`,
      `${invoiceNumber}.pdf`,
      'receipt PDF',
    );
  },

  retryTenantDomainProvisioning(
    id: number,
  ): Promise<TenantDomainProvisioningResult> {
    return apiRequest<TenantDomainProvisioningResult>(
      `/tenants/${id}/provision-domain`,
      {
        method: 'POST',
      },
    );
  },

  listTenantUsers(tenantId: number): Promise<SuperAdminTenantUsersResponse> {
    return apiRequest<SuperAdminTenantUsersResponse>(
      `/tenants/${tenantId}/users`,
    );
  },

  resetTenantUserPassword(
    tenantId: number,
    userId: number,
    newPassword?: string,
    autoGeneratePassword?: boolean,
  ): Promise<ResetTenantUserPasswordResponse> {
    return apiRequest<ResetTenantUserPasswordResponse>(
      `/tenants/${tenantId}/users/${userId}/password`,
      {
        method: 'PATCH',
        body: { newPassword, autoGeneratePassword },
      },
    );
  },

  getTenantRolesAndUnits(
    tenantId: number,
  ): Promise<TenantRolesAndUnitsResponse> {
    return apiRequest<TenantRolesAndUnitsResponse>(
      `/tenants/${tenantId}/roles-and-units`,
    );
  },

  createTenantUser(
    tenantId: number,
    payload: {
      fullName: string;
      email: string;
      roleId?: number;
      roleCode?: string;
      instituteId?: number | null;
      departmentId?: number | null;
      officeId?: number | null;
      employeeCode?: string | null;
      designation?: string | null;
      phone?: string | null;
      password?: string;
      autoGeneratePassword?: boolean;
      isActive?: boolean;
    },
  ): Promise<CreateTenantUserResponse> {
    return apiRequest<CreateTenantUserResponse>(
      `/tenants/${tenantId}/users`,
      {
        method: 'POST',
        body: payload,
      },
    );
  },

  bulkCreateTenantUsers(
    tenantId: number,
    users: Array<{
      fullName: string;
      email: string;
      roleId?: number;
      roleCode?: string;
      departmentCode?: string | null;
      employeeCode?: string | null;
      designation?: string | null;
      password?: string;
      autoGeneratePassword?: boolean;
    }>,
  ): Promise<BulkCreateTenantUsersResponse> {
    return apiRequest<BulkCreateTenantUsersResponse>(
      `/tenants/${tenantId}/users/bulk`,
      {
        method: 'POST',
        body: { users },
      },
    );
  },

  bulkImportTenantUsersCsv(
    tenantId: number,
    file: File,
  ): Promise<BulkCreateTenantUsersResponse> {
    const formData = new FormData();
    formData.append('file', file);
    return apiRequest<BulkCreateTenantUsersResponse>(
      `/tenants/${tenantId}/users/bulk-import`,
      {
        method: 'POST',
        body: formData,
      },
    );
  },

  impersonateTenantAdmin(
    tenantId: number,
  ): Promise<ImpersonateTenantAdminResponse> {
    return apiRequest<ImpersonateTenantAdminResponse>(
      `/tenants/${tenantId}/impersonate`,
      {
        method: 'POST',
      },
    );
  },

  updateTenantPasswordPolicy(
    tenantId: number,
    allowSelfPasswordChange: boolean,
  ): Promise<SuperAdminTenantItem> {
    return apiRequest<SuperAdminTenantItem>(
      `/tenants/${tenantId}/password-policy`,
      {
        method: 'PATCH',
        body: { allowSelfPasswordChange },
      },
    );
  },

  listSecurityLogs(params: {
    universityId?: number;
    actionType?: string;
    search?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<SuperAdminSecurityLogsResponse> {
    return apiRequest<SuperAdminSecurityLogsResponse>(
      '/tenants/security-logs',
      {
        query: { ...params },
      },
    );
  },

  async updateTenantStatus(
    tenantId: number,
    isActive: boolean,
  ): Promise<SuperAdminTenantItem> {
    const res = await apiRequest<SuperAdminTenantItem>(
      `/tenants/${tenantId}/status`,
      {
        method: 'PATCH',
        body: { isActive, status: isActive ? 'ACTIVE' : 'SUSPENDED' },
      },
    );
    invalidateQueryCache(['admin:overview']);
    return res;
  },

  listStudents(params: {
    search?: string;
    instituteId?: number;
    departmentId?: number;
    semester?: number;
    isActive?: boolean;
    mentorStatus?: 'ASSIGNED' | 'UNASSIGNED' | 'INACTIVE';
    page?: number;
    limit?: number;
  } = {}): Promise<PaginatedResponse<AdminSafeStudent>> {
    return apiRequest<PaginatedResponse<AdminSafeStudent>>('/admin/students', {
      query: { ...params },
    });
  },

  listStudentMentors(): Promise<AdminSafeStudentMentor[]> {
    return cachedFetch('admin:student-mentors', 60_000, () =>
      apiRequest<AdminSafeStudentMentor[]>('/admin/students/mentors'),
    );
  },

  async createStudent(payload: {
    fullName: string;
    enrollmentNo: string;
    email: string;
    phone?: string | null;
    instituteId?: number | null;
    departmentId?: number | null;
    semester?: number | null;
    batchYear?: string | null;
    program?: string | null;
    counselorId?: number | null;
    password?: string;
    autoGeneratePassword?: boolean;
    isActive?: boolean;
  }): Promise<AdminSafeStudent> {
    const res = await apiRequest<AdminSafeStudent>('/admin/students', {
      method: 'POST',
      body: payload,
    });
    invalidateQueryCache(['admin:overview', 'admin:student-mentors']);
    return res;
  },

  async updateStudent(
    id: number,
    payload: {
      fullName?: string;
      enrollmentNo?: string;
      email?: string;
      phone?: string | null;
      instituteId?: number | null;
      departmentId?: number | null;
      semester?: number | null;
      batchYear?: string | null;
      program?: string | null;
      counselorId?: number | null;
      isActive?: boolean;
      password?: string | null;
      autoGeneratePassword?: boolean;
    },
  ): Promise<AdminSafeStudent> {
    const res = await apiRequest<AdminSafeStudent>(`/admin/students/${id}`, {
      method: 'PATCH',
      body: payload,
    });
    invalidateQueryCache(['admin:overview', 'admin:student-mentors']);
    return res;
  },

  async bulkImportStudentsCsv(file: File): Promise<BulkStudentImportSummary> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiRequest<BulkStudentImportSummary>(
      '/admin/students/bulk-import',
      {
        method: 'POST',
        body: formData,
      },
    );
    invalidateQueryCache(['admin:overview', 'admin:student-mentors']);
    return res;
  },

  async downloadStudentTemplate(): Promise<void> {
    await downloadAuthorizedCsv(
      '/admin/students/template',
      'student-import-template.csv',
    );
  },

  async exportUsersCsv(
    params: {
      search?: string;
      roleId?: number;
      departmentId?: number;
      isActive?: boolean;
    } = {},
  ): Promise<void> {
    const dateTag = new Date().toISOString().slice(0, 10);
    await downloadAuthorizedCsv(
      '/admin/users/export',
      `staff_users_export_${dateTag}.csv`,
      { ...params },
    );
  },

  async exportStudentsCsv(
    params: {
      search?: string;
      instituteId?: number;
      departmentId?: number;
      semester?: number;
      isActive?: boolean;
      mentorStatus?: 'ASSIGNED' | 'UNASSIGNED' | 'INACTIVE';
    } = {},
  ): Promise<void> {
    const dateTag = new Date().toISOString().slice(0, 10);
    await downloadAuthorizedCsv(
      '/admin/students/export',
      `students_export_${dateTag}.csv`,
      { ...params },
    );
  },
};
