import { NOTESHEET_WORKFLOW_ORDER } from '../../../common/constants';
import { NotesheetAction, RoleCode } from '../../../common/enums';
import { formatCurrencyINR } from '../../../common/utils';
import { Notesheet, NotesheetHistory } from '../entities';
import { getChainIndex } from './notesheet-workflow.helper';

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
  actedAt: Date | null;
  remarks: string | null;
  signatureTag: string | null;
}

export interface ApprovalSummaryResult {
  blocks: ApprovalSignatureBlock[];
  remarksNotes: Array<{
    version: number;
    role: RoleCode | null;
    actorName: string | null;
    action: NotesheetAction;
    hasRevision: boolean;
    remarks: string;
    actedAt: Date;
  }>;
}

function formatReadableMoney(
  raw: string | number | boolean | null | undefined,
): string | null {
  if (raw === null || raw === undefined || typeof raw === 'boolean') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? formatCurrencyINR(raw) : null;
  }
  const match = raw.trim().match(/^Rs\.?\s*([0-9,]+(?:\.[0-9]+)?)$/i);
  if (!match) return null;
  const numeric = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(numeric)) return null;
  return formatCurrencyINR(numeric);
}

export function formatChangeSummaryReadable(
  changeSummary: NonNullable<NotesheetHistory['changeSummary']>,
): string {
  const parts: string[] = [];

  for (const change of changeSummary.changedFields) {
    if (change.field === 'items') {
      if (change.before && change.after && change.before === change.after) {
        continue;
      }
      parts.push(
        `Line items updated (${change.before ?? '0'} -> ${change.after ?? '0'})`,
      );
      continue;
    }

    if (change.field === 'sanctionedAmount') {
      const prevAmt = formatReadableMoney(change.before) ?? change.before;
      const nextAmt = formatReadableMoney(change.after) ?? change.after ?? '—';
      if (prevAmt && prevAmt !== nextAmt) {
        parts.push(
          `Final Sanctioned Amount: ${nextAmt} [Locked] (revised from ${prevAmt})`,
        );
      } else {
        parts.push(`Final Sanctioned Amount: ${nextAmt} [Locked]`);
      }
      continue;
    }

    if (change.field === 'requestedAmount') {
      const prevAmt = formatReadableMoney(change.before) ?? change.before ?? '—';
      const nextAmt = formatReadableMoney(change.after) ?? change.after ?? '—';
      parts.push(`Revised amount: ${prevAmt} -> ${nextAmt}`);
      continue;
    }

    if (change.field === 'budgetStatus') {
      const cleanLabel = (v: string | number | boolean | null | undefined) =>
        String(v ?? '—')
          .toLowerCase()
          .replace(/_/g, ' ')
          .replace(/\b\w/g, (m) => m.toUpperCase());
      parts.push(
        `Budget status: ${cleanLabel(change.before)} -> ${cleanLabel(change.after)}`,
      );
      continue;
    }

    parts.push(`${change.label}: ${change.before ?? '—'} -> ${change.after ?? '—'}`);
  }

  return parts.join('; ');
}

const STAGE_TITLES: Record<
  Exclude<RoleCode, RoleCode.ADMIN | RoleCode.SUPER_ADMIN | RoleCode.STUDENT>,
  string
> = {
  [RoleCode.FACULTY]: 'Initiated By (Faculty / Staff)',
  [RoleCode.HOD]: 'Head of Department (HOD)',
  [RoleCode.HOI]: 'Principal / Head of Institute (HOI)',
  [RoleCode.RO_OFFICE]: 'Registrar Office (R.O) Endorsement',
  [RoleCode.VICE_PRESIDENT]: 'Vice President (Final Sanction)',
  [RoleCode.ACADEMIC_HEAD]: 'Academic Head (Supervision)',
  [RoleCode.ACCOUNTS]: 'Accounts Department (Disbursement)',
};

const SIGNED_ACTIONS: ReadonlySet<NotesheetAction> = new Set([
  NotesheetAction.SUBMITTED,
  NotesheetAction.RESUBMITTED,
  NotesheetAction.FORWARDED,
  NotesheetAction.ENDORSED,
  NotesheetAction.APPROVED,
]);

export function buildApprovalSummary(notesheet: Notesheet): ApprovalSummaryResult {
  const history = [...(notesheet.history ?? [])].sort(
    (a, b) =>
      new Date(a.actedAt).getTime() - new Date(b.actedAt).getTime() ||
      a.id - b.id,
  );

  // Only consider actions from the latest submission/resubmission pass for current signatures.
  let passStartIndex = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (
      history[i].action === NotesheetAction.SUBMITTED ||
      history[i].action === NotesheetAction.RESUBMITTED
    ) {
      passStartIndex = i;
      break;
    }
  }
  const currentPassHistory = history.slice(passStartIndex);

  const initiationEntry =
    [...currentPassHistory]
      .reverse()
      .find(
        (h) =>
          h.action === NotesheetAction.RESUBMITTED ||
          h.action === NotesheetAction.SUBMITTED,
      ) ??
    history.find((h) => h.action === NotesheetAction.CREATED) ??
    null;

  const initiatorRole =
    initiationEntry?.fromRole ??
    notesheet.initiatorUser?.role?.code ??
    RoleCode.FACULTY;
  const initiatorIndex = Math.max(0, getChainIndex(initiatorRole));

  const blocks: ApprovalSignatureBlock[] = [];

  // Block 1: Initiated By
  blocks.push({
    stepNumber: 1,
    title: 'Initiated By (Faculty / Staff)',
    role: initiatorRole,
    status:
      initiationEntry &&
      (initiationEntry.action === NotesheetAction.SUBMITTED ||
        initiationEntry.action === NotesheetAction.RESUBMITTED)
        ? 'SIGNED'
        : 'PENDING',
    version: initiationEntry?.version ?? null,
    actorName:
      initiationEntry?.actedByUser?.fullName ??
      notesheet.initiatorUser?.fullName ??
      null,
    actorDesignation:
      initiationEntry?.actedByUser?.designation ??
      notesheet.initiatorUser?.designation ??
      null,
    actedAt: initiationEntry?.actedAt ?? notesheet.submittedAt ?? null,
    remarks: initiationEntry?.remarks ?? null,
    signatureTag:
      initiationEntry &&
      (initiationEntry.action === NotesheetAction.SUBMITTED ||
        initiationEntry.action === NotesheetAction.RESUBMITTED)
        ? `SIG-INIT-v${initiationEntry.version}-${initiationEntry.id}`
        : null,
  });

  // Blocks 2..5: HOD, HOI, RO_OFFICE, VICE_PRESIDENT
  const reviewerRoles = NOTESHEET_WORKFLOW_ORDER.filter(
    (r) => r !== RoleCode.FACULTY,
  );

  reviewerRoles.forEach((role, idx) => {
    const stepNumber = idx + 2;
    const roleIndex = getChainIndex(role);
    const title =
      STAGE_TITLES[
        role as Exclude<
          RoleCode,
          RoleCode.ADMIN | RoleCode.SUPER_ADMIN | RoleCode.STUDENT
        >
      ];

    // If initiated at a higher role (e.g. HOD initiated), earlier review roles are skipped,
    // except if the role itself is the final VP stage when VP initiated.
    const isInitiatorAtFinalStage =
      role === RoleCode.VICE_PRESIDENT &&
      initiatorRole === RoleCode.VICE_PRESIDENT;

    if (roleIndex < initiatorIndex && !isInitiatorAtFinalStage) {
      blocks.push({
        stepNumber,
        title,
        role,
        status: 'SKIPPED',
        version: null,
        actorName: null,
        actorDesignation: null,
        actedAt: null,
        remarks: 'Initiated at higher authority',
        signatureTag: null,
      });
      return;
    }

    const latestForRole = findLatestRoleAction(currentPassHistory, role);
    if (!latestForRole) {
      blocks.push({
        stepNumber,
        title,
        role,
        status: 'PENDING',
        version: null,
        actorName: null,
        actorDesignation: null,
        actedAt: null,
        remarks: null,
        signatureTag: null,
      });
      return;
    }

    let status: ApprovalBlockStatus = 'PENDING';
    if (SIGNED_ACTIONS.has(latestForRole.action)) {
      status = 'SIGNED';
    } else if (latestForRole.action === NotesheetAction.HELD) {
      status = 'ON_HOLD';
    } else if (latestForRole.action === NotesheetAction.RETURNED_FOR_REVISION) {
      status = 'RETURNED';
    } else if (latestForRole.action === NotesheetAction.REJECTED) {
      status = 'REJECTED';
    }

    blocks.push({
      stepNumber,
      title,
      role,
      status,
      version: latestForRole.version,
      actorName: latestForRole.actedByUser?.fullName ?? null,
      actorDesignation: latestForRole.actedByUser?.designation ?? null,
      actedAt: latestForRole.actedAt,
      remarks: latestForRole.remarks,
      signatureTag:
        status === 'SIGNED'
          ? `SIG-${role}-v${latestForRole.version}-${latestForRole.id}`
          : null,
    });
  });

  const ROUTINE_ACTIONS = new Set<NotesheetAction>([
    NotesheetAction.CREATED,
    NotesheetAction.SUBMITTED,
    NotesheetAction.UPDATED,
    NotesheetAction.RESUBMITTED,
  ]);

  const isPlaceholderRemark = (text: string | null | undefined): boolean => {
    if (!text) return true;
    const normalized = text.trim().toLowerCase().replace(/[.\s]+$/g, '');
    return (
      normalized.length === 0 ||
      normalized === 'na' ||
      normalized === 'n/a' ||
      normalized === 'nil' ||
      normalized === 'none' ||
      normalized === '-' ||
      normalized === '—'
    );
  };

  const remarksNotes = history
    .filter((h) => {
      if (ROUTINE_ACTIONS.has(h.action)) {
        return false;
      }
      if (
        h.action === NotesheetAction.INWARD_ASSIGNED &&
        (!h.remarks ||
          /^RO Office (?:generated|recorded) inward number\b/i.test(
            h.remarks.trim(),
          ))
      ) {
        return false;
      }
      return true;
    })
    .map((h) => {
      const parts: string[] = [];
      const trimmedRemark = h.remarks?.trim() ?? '';
      if (!isPlaceholderRemark(trimmedRemark)) {
        parts.push(trimmedRemark);
      }
      const hasRevision = Boolean(h.changeSummary?.changedFields?.length);
      if (hasRevision && h.changeSummary) {
        const readableDiff = formatChangeSummaryReadable(h.changeSummary);
        if (readableDiff) {
          parts.push(readableDiff);
        }
      }
      if (h.action === NotesheetAction.APPROVED && parts.length === 0) {
        parts.push('Final approval & sanction granted [Locked]');
      }
      if (parts.length === 0) {
        return null;
      }
      return {
        version: h.version,
        role: h.fromRole,
        actorName: h.actedByUser?.fullName ?? null,
        action: h.action,
        hasRevision,
        remarks: parts.join(' — '),
        actedAt: h.actedAt,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  return { blocks, remarksNotes };
}

function findLatestRoleAction(
  entries: NotesheetHistory[],
  role: RoleCode,
): NotesheetHistory | null {
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (
      entry.fromRole === role &&
      entry.action !== NotesheetAction.CREATED &&
      entry.action !== NotesheetAction.UPDATED &&
      entry.action !== NotesheetAction.INWARD_ASSIGNED
    ) {
      // Do not treat initiation's SUBMITTED/RESUBMITTED by a reviewer-role initiator as their own approval
      if (
        (entry.action === NotesheetAction.SUBMITTED ||
          entry.action === NotesheetAction.RESUBMITTED) &&
        role !== RoleCode.FACULTY
      ) {
        continue;
      }
      return entry;
    }
  }
  return null;
}
