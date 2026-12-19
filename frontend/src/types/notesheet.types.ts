export type RoleCode =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'PRESIDENT'
  | 'FACULTY'
  | 'HOD'
  | 'HOI'
  | 'RO_OFFICE'
  | 'VICE_PRESIDENT'
  | 'ACADEMIC_HEAD'
  | 'ACCOUNTS'
  | 'STUDENT';

export type SubscriptionPlan = 'TRIAL' | 'STARTER' | 'PRO' | 'ENTERPRISE';
export type BillingCycle = 'MONTHLY' | 'ANNUAL' | 'CUSTOM';
export type SubscriptionPaymentStatus = 'PAID' | 'TRIAL' | 'DUE' | 'OVERDUE';

export type DepartmentType = 'INSTITUTE' | 'DEPARTMENT' | 'OFFICE' | 'BRANCH';

export type AccessScope =
  | 'ALL_UNIVERSITY'
  | 'ALL_ACADEMIC'
  | 'INSTITUTE'
  | 'DEPARTMENT'
  | 'OFFICE_BRANCH';

export interface UserModulePermissions {
  notesheets: {
    view: boolean;
    create: boolean;
    approve: boolean;
    export: boolean;
  };
  reports: {
    view: boolean;
    export: boolean;
  };
  users: {
    manage: boolean;
  };
  audit: {
    view: boolean;
  };
  organization: {
    setup: boolean;
  };
}

export type NotesheetType =
  | 'ACADEMIC'
  | 'ADMINISTRATIVE'
  | 'FINANCIAL'
  | 'PROCUREMENT'
  | 'INFRASTRUCTURE'
  | 'EVENT'
  | 'REMUNERATION_TA'
  | 'REIMBURSEMENT_FUND_TRANSFER'
  | 'GENERAL';

export type NotesheetPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export type NotesheetVisibility = 'NORMAL' | 'CONFIDENTIAL' | 'RESTRICTED';

export type BudgetStatus =
  | 'NOT_APPLICABLE'
  | 'SUBJECT_TO_ALLOCATION'
  | 'ALLOCATED'
  | 'APPROVED'
  | 'REJECTED';

export type NotesheetPaymentStatus = 'NOT_APPLICABLE' | 'PENDING_PAYMENT' | 'PAID';

export type NotesheetStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'IN_REVIEW'
  | 'ON_HOLD'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export type NotesheetAction =
  | 'CREATED'
  | 'UPDATED'
  | 'SUBMITTED'
  | 'RESUBMITTED'
  | 'FORWARDED'
  | 'ENDORSED'
  | 'APPROVED'
  | 'HELD'
  | 'RETURNED_FOR_REVISION'
  | 'REJECTED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'INWARD_ASSIGNED'
  | 'PAYMENT_RECORDED'
  | 'COMMENTED';

export type WorkflowAction =
  | 'APPROVE'
  | 'FORWARD'
  | 'RETURN'
  | 'REJECT'
  | 'HOLD'
  | 'RESUBMIT'
  | 'SEND_TO_DEPARTMENT_CHAIN';

export type AttachmentCategory =
  | 'FUND_TRANSFER_FORM'
  | 'TA_DA_HONORARIUM_BILL'
  | 'CANCELLED_CHEQUE_PASSBOOK'
  | 'RC_VEHICLE_PROOF'
  | 'VENDOR_BILL_INVOICE'
  | 'CHEQUE_RC_PROOF'
  | 'QUOTATION_1'
  | 'QUOTATION_2'
  | 'QUOTATION_3'
  | 'QUOTATION'
  | 'SUPPORTING_DOCUMENT'
  | 'APPROVAL_MEMO'
  | 'OTHER';

export type NotesheetItemType = 'GENERAL' | 'EXPERT_TA';

export type NotesheetRoutingMode = 'STANDARD' | 'DIRECT_TO_REGISTRAR';

export interface CoInitiatorOption {
  id: number;
  fullName: string;
  email: string;
  designation: string | null;
  roleCode: RoleCode | null;
  roleName: string | null;
  instituteId: number | null;
  departmentId: number | null;
  departmentCode: string | null;
  departmentName: string | null;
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
  accessScope?: AccessScope;
  permissions?: UserModulePermissions;
  assignmentEffectiveFrom?: string | null;
  canViewPriorHistory?: boolean;
  canRouteDirectRegistrar?: boolean;
  isSuperAdmin?: boolean;
  impersonatedBy?: number | null;
  impersonatedByEmail?: string | null;
  impersonatedByName?: string | null;
  email: string;
  fullName: string;
  designation?: string | null;
}

export interface TenantBranding {
  id: number;
  slug: string;
  code: string;
  name: string;
  shortName: string | null;
  logoUrl: string | null;
  tagline: string | null;
  allowSelfPasswordChange?: boolean;
  isActive: boolean;
}

export interface TenantDomainProvisioningResult {
  status: 'provisioned' | 'partial' | 'manual_required';
  domain: string;
  cnameRecord: string;
  cnameTarget: string;
  summary: string;
  cloudflare: {
    status: 'created' | 'already_exists' | 'skipped' | 'failed';
    recordName: string;
    target: string;
    message: string;
  };
  vercel: {
    status: 'created' | 'already_exists' | 'skipped' | 'failed';
    domain: string;
    message: string;
  };
}

export interface CredentialCsvRow {
  university: string;
  name: string;
  email: string;
  role: string;
  department: string;
  portalUrl: string;
  temporaryPassword: string;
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
  maxUsers?: number | null;
  billingCycle: BillingCycle | string;
  amount: number;
  paymentStatus: SubscriptionPaymentStatus;
  paymentMethod: string | null;
  transactionReference: string | null;
  paidAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  notes: string | null;
  createdAt: string;
}

export interface TenantBillingResponse {
  tenant: SuperAdminTenantItem;
  invoices: SaasInvoiceItem[];
}

export interface SuperAdminTenantItem extends TenantBranding {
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
  createdAt: string;
  updatedAt: string;
  stats: {
    usersCount: number;
    departmentsCount: number;
    notesheetsCount: number;
    categoriesCount: number;
  };
  provisioning?: TenantDomainProvisioningResult;
  adminCredential?: CredentialCsvRow;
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
  lastLoginAt: string | null;
  createdAt: string;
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
  tenant: TenantBranding;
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
  credential: CredentialCsvRow;
}

export interface TenantRolesAndUnitsResponse {
  tenant: TenantBranding;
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
  credential: CredentialCsvRow;
}

export interface BulkCreateTenantUsersResponse {
  totalRows: number;
  createdCount: number;
  skippedCount: number;
  errorCount: number;
  createdCredentials: CredentialCsvRow[];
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
  createdAt: string;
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

export interface TenantScope {
  universityId: number;
  accessScope?: AccessScope;
  instituteId?: number | null;
  departmentId: number | null;
  officeId?: number | null;
  isUniversityWide: boolean;
  isSuperAdmin: boolean;
  assignmentEffectiveFrom?: string | null;
}

export interface DepartmentOption {
  id: number;
  code: string;
  name: string;
  type: DepartmentType;
  parentId?: number | null;
  allowDirectRegistrar?: boolean;
}

export interface NotesheetItem {
  id?: number;
  srNo: number;
  itemType?: NotesheetItemType;
  itemDescription: string;
  qty: string | number;
  unitLabel?: string | null;
  unitRate: string | number;
  expertName?: string | null;
  expertDetails?: string | null;
  honorariumAmount?: string | number | null;
  travelDistanceKm?: string | number | null;
  taRatePerKm?: string | number | null;
  taAmount?: string | number | null;
  totalAmount?: string | number;
}

export interface NotesheetAttachment {
  id: number;
  title: string;
  fileName: string;
  category: AttachmentCategory;
  fileUrl: string | null;
  storagePath: string | null;
  mimeType: string | null;
  fileSize: number | null;
  uploadedBy: number;
  uploadedByUser?: { id: number; fullName: string } | null;
  createdAt: string;
}

export interface NotesheetRevisionChangeField {
  field: string;
  label: string;
  before: string | number | boolean | null;
  after: string | number | boolean | null;
}

export interface NotesheetRevisionChangeSummary {
  previousVersion: number;
  newVersion: number;
  changedFields: NotesheetRevisionChangeField[];
}

export interface NotesheetHistoryEntry {
  id: number;
  action: NotesheetAction;
  fromRole: RoleCode | null;
  toRole: RoleCode | null;
  version: number;
  remarks: string | null;
  changeSummary?: NotesheetRevisionChangeSummary | null;
  signatureReference: string | null;
  actedBy: number;
  actedByUser?: {
    id: number;
    fullName: string;
    designation?: string | null;
    role?: { code: RoleCode; name: string } | null;
  } | null;
  actedAt: string;
}

export interface FundTransferDetails {
  beneficiaryName?: string | null;
  accountNumber?: string | null;
  accountType?: 'SB' | 'CB' | null;
  bankBranchName?: string | null;
  ifscCode?: string | null;
  purpose?: string | null;
  concernedPersonContact?: string | null;
  policyRateReference?: string | null;
}

export interface Notesheet {
  id: number;
  universityId: number;
  university?: {
    id: number;
    code: string;
    slug?: string;
    name: string;
    shortName?: string | null;
    logoUrl?: string | null;
  } | null;
  outwardNumber: string | null;
  inwardNumber: string | null;
  version: number;
  instituteId: number | null;
  institute?: DepartmentOption | null;
  departmentId: number;
  department?: DepartmentOption | null;
  targetUnitId?: number | null;
  targetUnit?: DepartmentOption | null;
  coInitiatorUserId?: number | null;
  coInitiatorUser?: {
    id: number;
    fullName: string;
    email: string;
    designation?: string | null;
    role?: { code: RoleCode; name: string } | null;
  } | null;
  routingMode?: NotesheetRoutingMode;
  notesheetType: NotesheetType;
  subject: string;
  priority: NotesheetPriority;
  visibility: NotesheetVisibility;
  requiredByDate: string | null;
  workflowDueDate: string | null;
  referenceNo: string | null;
  relatedNotesheetId: number | null;
  relatedNotesheet?: Pick<Notesheet, 'id' | 'outwardNumber' | 'subject'> | null;
  description: string;
  detailedJustification: string;
  requestedAction: string | null;
  routingNotes: string | null;
  attachmentUrl: string | null;
  attachmentTitle: string | null;
  hasFinancialExpenditure: boolean;
  requestedAmount: string | null;
  sanctionedAmount: string | null;
  budgetHead: string | null;
  expenseCategory: string | null;
  expensePurpose?: string | null;
  payeeName?: string | null;
  budgetStatus: BudgetStatus;
  paymentStatus?: NotesheetPaymentStatus;
  paymentReference?: string | null;
  paidAt?: string | null;
  paidByUserId?: number | null;
  paidByUser?: {
    id: number;
    fullName: string;
    email: string;
    role?: { code: RoleCode; name: string } | null;
  } | null;
  fundTransferDetails?: FundTransferDetails | null;
  status: NotesheetStatus;
  currentStepRole: RoleCode | null;
  initiatorUserId: number;
  initiatorUser?: {
    id: number;
    fullName: string;
    email: string;
    designation?: string | null;
    role?: { code: RoleCode; name: string } | null;
  } | null;
  verificationCode: string | null;
  submittedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items?: NotesheetItem[];
  attachments?: NotesheetAttachment[];
  history?: NotesheetHistoryEntry[];
}

export type ApprovalBlockStatus =
  | 'SIGNED'
  | 'PENDING'
  | 'ON_HOLD'
  | 'RETURNED'
  | 'REJECTED'
  | 'SKIPPED';

export interface ApprovalSignatureBlock {
  stepNumber: number;
  title: string;
  role: RoleCode;
  status: ApprovalBlockStatus;
  version: number | null;
  actorName: string | null;
  actorDesignation: string | null;
  actedAt: string | null;
  remarks: string | null;
  signatureTag: string | null;
}

export interface VerificationApprovalBlock extends ApprovalSignatureBlock {
  revisionNote: string | null;
}

export interface VerificationItemParticular {
  srNo: number;
  itemType: NotesheetItemType;
  label: string;
  qty?: number | null;
  unitLabel?: string | null;
  unitRate?: number | null;
  honorariumAmount?: number | null;
  taAmount?: number | null;
  taDetails?: string | null;
  amount: number;
}

export interface VerificationFinancialSummary {
  hasFinancialExpenditure: boolean;
  isProtected: boolean;
  isFinalSanctioned: boolean;
  isLocked: boolean;
  originalRequestedAmount: number | null;
  requestedAmount?: number | null;
  hasRevisedAmount: boolean;
  revisedAmount: number | null;
  revisedByRole: RoleCode | null;
  revisedVersion: number | null;
  finalSanctionedAmount: number | null;
  approvedAmount?: number | null;
  budgetStatus: BudgetStatus;
  budgetHead?: string | null;
  expenseCategory?: string | null;
  expensePurpose?: string | null;
  workPurpose?: string | null;
  itemParticulars?: VerificationItemParticular[];
  payeeName?: string | null;
  paymentStatus?: NotesheetPaymentStatus;
  paymentReference?: string | null;
  paidAt?: string | null;
  paidByName?: string | null;
}

export interface VerificationMilestone {
  id: number;
  version: number;
  action: NotesheetAction;
  role: RoleCode | null;
  actorName: string | null;
  summary: string;
  actedAt: string;
  isRevision: boolean;
  isFinalSanction: boolean;
}

export interface NotesheetVerificationSummary {
  verified: true;
  notesheetId?: number | null;
  verificationCode: string;
  outwardNumber: string | null;
  inwardNumber: string | null;
  version: number;
  status: NotesheetStatus;
  priority: NotesheetPriority;
  visibility: NotesheetVisibility;
  isConfidentialProtected: boolean;
  notesheetType: NotesheetType;
  subject: string;
  university: {
    name: string;
    shortName: string | null;
    code: string;
  };
  institute: {
    name: string;
    code: string;
  } | null;
  department: {
    name: string;
    code: string;
  };
  initiator: {
    fullName: string;
    designation: string | null;
  };
  submittedAt: string | null;
  completedAt: string | null;
  financialVerification: VerificationFinancialSummary;
  approvalSummary: VerificationApprovalBlock[];
  milestones: VerificationMilestone[];
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
