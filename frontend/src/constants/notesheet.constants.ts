import {
  NOTESHEET_TEMPLATES,
} from '../config/notesheet-templates.config';
import type {
  AttachmentCategory,
  BudgetStatus,
  DepartmentOption,
  NotesheetAction,
  NotesheetPriority,
  NotesheetStatus,
  NotesheetType,
  NotesheetVisibility,
  RoleCode,
} from '../types/notesheet.types';

export const ROLE_LABELS: Record<RoleCode, string> = {
  SUPER_ADMIN: 'Platform Super Admin',
  ADMIN: 'System Admin',
  PRESIDENT: 'President',
  FACULTY: 'Faculty / Staff',
  HOD: 'Head of Department (HOD)',
  HOI: 'Principal / Head of Institute (HOI)',
  RO_OFFICE: 'Registrar Office (R.O)',
  VICE_PRESIDENT: 'Vice President (Final Sanction)',
  ACADEMIC_HEAD: 'Academic Head (Supervision)',
  ACCOUNTS: 'Accounts Department',
  STUDENT: 'Student',
};

export const WORKFLOW_CHAIN: readonly RoleCode[] = [
  'FACULTY',
  'HOD',
  'HOI',
  'RO_OFFICE',
  'VICE_PRESIDENT',
];

export const NOTESHEET_TYPE_OPTIONS: Array<{ value: NotesheetType; label: string }> =
  Object.values(NOTESHEET_TEMPLATES).map((template) => ({
    value: template.type,
    label: template.label,
  }));

export const PRIORITY_OPTIONS: Array<{ value: NotesheetPriority; label: string }> = [
  { value: 'LOW', label: 'LOW' },
  { value: 'NORMAL', label: 'NORMAL' },
  { value: 'HIGH', label: 'HIGH' },
  { value: 'URGENT', label: 'URGENT' },
];

export const VISIBILITY_OPTIONS: Array<{ value: NotesheetVisibility; label: string }> = [
  { value: 'NORMAL', label: 'NORMAL' },
  { value: 'CONFIDENTIAL', label: 'CONFIDENTIAL' },
  { value: 'RESTRICTED', label: 'RESTRICTED' },
];

export const BUDGET_STATUS_OPTIONS: Array<{ value: BudgetStatus; label: string }> = [
  { value: 'SUBJECT_TO_ALLOCATION', label: 'Subject to Executive Allocation' },
  { value: 'ALLOCATED', label: 'Allocated in Department Budget' },
  { value: 'APPROVED', label: 'Budget Approved' },
  { value: 'NOT_APPLICABLE', label: 'Not Applicable' },
  { value: 'REJECTED', label: 'Budget Rejected' },
];

export const ATTACHMENT_CATEGORY_OPTIONS: Array<{
  value: AttachmentCategory;
  label: string;
}> = [
  { value: 'FUND_TRANSFER_FORM', label: 'Fund Transfer Form' },
  { value: 'TA_DA_HONORARIUM_BILL', label: 'TA/DA/Honorarium Bill' },
  { value: 'CANCELLED_CHEQUE_PASSBOOK', label: 'Cancelled Cheque / Passbook' },
  { value: 'RC_VEHICLE_PROOF', label: 'RC / Vehicle Proof' },
  { value: 'VENDOR_BILL_INVOICE', label: 'Bill / Vendor Invoice' },
  { value: 'CHEQUE_RC_PROOF', label: 'Cheque / RC / Proof' },
  { value: 'QUOTATION_1', label: 'Quotation 1' },
  { value: 'QUOTATION_2', label: 'Quotation 2' },
  { value: 'QUOTATION_3', label: 'Quotation 3' },
  { value: 'QUOTATION', label: 'Quotation' },
  { value: 'SUPPORTING_DOCUMENT', label: 'Supporting Document' },
  { value: 'APPROVAL_MEMO', label: 'Approval Memo' },
  { value: 'OTHER', label: 'Other' },
];

export const QUICK_ATTACHMENT_BUTTONS: Array<{
  category: AttachmentCategory;
  label: string;
  tone: 'blue' | 'emerald';
}> = [
  { category: 'FUND_TRANSFER_FORM', label: '+ Fund Transfer Form', tone: 'emerald' },
  { category: 'TA_DA_HONORARIUM_BILL', label: '+ TA/DA/Honorarium Bill', tone: 'emerald' },
  { category: 'CANCELLED_CHEQUE_PASSBOOK', label: '+ Cancelled Cheque / Passbook', tone: 'blue' },
  { category: 'RC_VEHICLE_PROOF', label: '+ RC / Vehicle Proof', tone: 'blue' },
  { category: 'QUOTATION_1', label: '+ Quotation 1', tone: 'blue' },
  { category: 'QUOTATION_2', label: '+ Quotation 2', tone: 'blue' },
];

export const MAX_ATTACHMENT_SIZE_BYTES = 25 * 1024 * 1024;
export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
export const ALLOWED_ATTACHMENT_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.docx'];

export type BadgeTone = 'slate' | 'blue' | 'amber' | 'emerald' | 'rose' | 'indigo' | 'purple';

export const STATUS_BADGE_META: Record<
  NotesheetStatus,
  { label: string; tone: BadgeTone }
> = {
  DRAFT: { label: 'Draft', tone: 'slate' },
  SUBMITTED: { label: 'Submitted', tone: 'blue' },
  IN_REVIEW: { label: 'In Review', tone: 'indigo' },
  ON_HOLD: { label: 'On Hold', tone: 'amber' },
  CHANGES_REQUESTED: { label: 'Returned for Revision', tone: 'amber' },
  APPROVED: { label: 'Approved / Sanctioned', tone: 'emerald' },
  COMPLETED: { label: 'Completed', tone: 'emerald' },
  REJECTED: { label: 'Rejected (Returned)', tone: 'rose' },
  CANCELLED: { label: 'Cancelled', tone: 'slate' },
};

export const PRIORITY_BADGE_META: Record<
  NotesheetPriority,
  { label: string; tone: BadgeTone }
> = {
  LOW: { label: 'LOW', tone: 'slate' },
  NORMAL: { label: 'NORMAL', tone: 'blue' },
  HIGH: { label: 'HIGH', tone: 'amber' },
  URGENT: { label: 'URGENT', tone: 'rose' },
};

export const HISTORY_ACTION_LABELS: Record<
  NotesheetAction,
  { label: string; tone: BadgeTone }
> = {
  CREATED: { label: 'Created', tone: 'slate' },
  UPDATED: { label: 'Updated', tone: 'slate' },
  SUBMITTED: { label: 'Submitted Officially', tone: 'blue' },
  RESUBMITTED: { label: 'Resubmitted', tone: 'indigo' },
  FORWARDED: { label: 'Forwarded', tone: 'blue' },
  ENDORSED: { label: 'Approved & Endorsed', tone: 'emerald' },
  APPROVED: { label: 'Final Sanction Approved', tone: 'emerald' },
  HELD: { label: 'Put On Hold', tone: 'amber' },
  RETURNED_FOR_REVISION: { label: 'Returned (1 Step Back)', tone: 'amber' },
  REJECTED: { label: 'Rejected (1 Step Back)', tone: 'rose' },
  CANCELLED: { label: 'Cancelled', tone: 'slate' },
  COMPLETED: { label: 'Completed', tone: 'emerald' },
  INWARD_ASSIGNED: { label: 'R.O Inward Assigned', tone: 'purple' },
  PAYMENT_RECORDED: { label: 'Payment Recorded (Accounts)', tone: 'emerald' },
  COMMENTED: { label: 'Commented', tone: 'slate' },
};

// Fallback seeded departments matching Step 1 seed data until a dedicated /departments endpoint is added.
export const FALLBACK_DEPARTMENTS: readonly DepartmentOption[] = [
  { id: 1, code: 'SSCIT', name: 'Swarrnim School of Computing & IT', type: 'INSTITUTE', parentId: null },
  { id: 2, code: 'RO', name: 'Registrar Office', type: 'OFFICE', parentId: null },
  { id: 3, code: 'GEN_ADMIN', name: 'General Administration', type: 'OFFICE', parentId: 1 },
  { id: 4, code: 'CSE', name: 'Computer Science & Engineering', type: 'DEPARTMENT', parentId: 1 },
];
