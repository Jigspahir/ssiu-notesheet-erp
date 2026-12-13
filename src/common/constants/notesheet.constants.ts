import { NotesheetStatus } from '../enums';

export const MAX_ATTACHMENT_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_ATTACHMENTS_PER_UPLOAD = 10;

export const ALLOWED_ATTACHMENT_MIME_TO_EXT: Readonly<Record<string, readonly string[]>> = {
  'application/pdf': ['.pdf'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
} as const;

export const EDITABLE_NOTESHEET_STATUSES: ReadonlySet<NotesheetStatus> = new Set([
  NotesheetStatus.DRAFT,
  NotesheetStatus.CHANGES_REQUESTED,
  NotesheetStatus.REJECTED,
]);

export const ACTIVE_REVIEW_STATUSES: ReadonlySet<NotesheetStatus> = new Set([
  NotesheetStatus.SUBMITTED,
  NotesheetStatus.IN_REVIEW,
  NotesheetStatus.ON_HOLD,
]);

export const TERMINAL_NOTESHEET_STATUSES: ReadonlySet<NotesheetStatus> = new Set([
  NotesheetStatus.APPROVED,
  NotesheetStatus.COMPLETED,
  NotesheetStatus.CANCELLED,
]);
