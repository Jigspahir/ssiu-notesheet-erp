import { WORKFLOW_CHAIN } from '../../../constants/notesheet.constants';
import type {
  ApprovalBlockStatus,
  ApprovalSignatureBlock,
  Notesheet,
  NotesheetAction,
  NotesheetHistoryEntry,
  RoleCode,
} from '../../../types/notesheet.types';
import { formatCurrencyINR } from '../../../utils/formatters';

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

function formatChangeSummaryReadable(
  changeSummary: NonNullable<NotesheetHistoryEntry['changeSummary']>,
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
  Exclude<RoleCode, 'ADMIN' | 'SUPER_ADMIN' | 'STUDENT'>,
  string
> = {
  FACULTY: 'Initiated By (Faculty / Staff)',
  HOD: 'Head of Department (HOD)',
  HOI: 'Principal / Head of Institute (HOI)',
  RO_OFFICE: 'Registrar Office (R.O) Endorsement',
  VICE_PRESIDENT: 'Vice President (Final Sanction)',
  PRESIDENT: 'President (Executive Authority)',
  ACADEMIC_HEAD: 'Academic Head (Supervision)',
  ACCOUNTS: 'Accounts Department (Disbursement)',
};

const SIGNED_ACTIONS = new Set<NotesheetAction>([
  'SUBMITTED',
  'RESUBMITTED',
  'FORWARDED',
  'ENDORSED',
  'APPROVED',
]);

export function buildApprovalBlocksFromNotesheet(notesheet: Notesheet): {
  blocks: ApprovalSignatureBlock[];
  remarksNotes: Array<{
    version: number;
    role: RoleCode | null;
    actorName: string | null;
    action: NotesheetAction;
    hasRevision: boolean;
    remarks: string;
    actedAt: string;
  }>;
} {
  const history = [...(notesheet.history ?? [])].sort(
    (a, b) =>
      new Date(a.actedAt).getTime() - new Date(b.actedAt).getTime() ||
      a.id - b.id,
  );

  let passStartIdx = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (
      history[i].action === 'SUBMITTED' ||
      history[i].action === 'RESUBMITTED'
    ) {
      passStartIdx = i;
      break;
    }
  }
  const currentPass = history.slice(passStartIdx);

  const initEntry =
    [...currentPass]
      .reverse()
      .find(
        (h) => h.action === 'RESUBMITTED' || h.action === 'SUBMITTED',
      ) ??
    history.find((h) => h.action === 'CREATED') ??
    null;

  const initiatorRole: RoleCode =
    initEntry?.fromRole ??
    notesheet.initiatorUser?.role?.code ??
    'FACULTY';
  const initiatorIdx = Math.max(0, WORKFLOW_CHAIN.indexOf(initiatorRole));

  const blocks: ApprovalSignatureBlock[] = [
    {
      stepNumber: 1,
      title: STAGE_TITLES.FACULTY,
      role: initiatorRole,
      status:
        initEntry &&
        (initEntry.action === 'SUBMITTED' || initEntry.action === 'RESUBMITTED')
          ? 'SIGNED'
          : 'PENDING',
      version: initEntry?.version ?? null,
      actorName:
        initEntry?.actedByUser?.fullName ??
        notesheet.initiatorUser?.fullName ??
        null,
      actorDesignation:
        initEntry?.actedByUser?.designation ??
        notesheet.initiatorUser?.designation ??
        null,
      actedAt: initEntry?.actedAt ?? notesheet.submittedAt ?? null,
      remarks: initEntry?.remarks ?? null,
      signatureTag:
        initEntry &&
        (initEntry.action === 'SUBMITTED' || initEntry.action === 'RESUBMITTED')
          ? `SIG-INIT-v${initEntry.version}-${initEntry.id}`
          : null,
    },
  ];

  const reviewerRoles = WORKFLOW_CHAIN.filter((r) => r !== 'FACULTY');
  reviewerRoles.forEach((role, idx) => {
    const stepNumber = idx + 2;
    const roleIdx = WORKFLOW_CHAIN.indexOf(role);
    const title =
      STAGE_TITLES[
        role as Exclude<RoleCode, 'ADMIN' | 'SUPER_ADMIN' | 'STUDENT'>
      ];
    const isSelfVp = role === 'VICE_PRESIDENT' && initiatorRole === 'VICE_PRESIDENT';

    if (roleIdx < initiatorIdx && !isSelfVp) {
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

    const latest = findLatestRoleAction(currentPass, role);
    if (!latest) {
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
    if (SIGNED_ACTIONS.has(latest.action)) status = 'SIGNED';
    else if (latest.action === 'HELD') status = 'ON_HOLD';
    else if (latest.action === 'RETURNED_FOR_REVISION') status = 'RETURNED';
    else if (latest.action === 'REJECTED') status = 'REJECTED';

    blocks.push({
      stepNumber,
      title,
      role,
      status,
      version: latest.version,
      actorName: latest.actedByUser?.fullName ?? null,
      actorDesignation: latest.actedByUser?.designation ?? null,
      actedAt: latest.actedAt,
      remarks: latest.remarks,
      signatureTag:
        status === 'SIGNED'
          ? `SIG-${role}-v${latest.version}-${latest.id}`
          : null,
    });
  });

  const ROUTINE_ACTIONS = new Set<NotesheetAction>([
    'CREATED',
    'SUBMITTED',
    'UPDATED',
    'RESUBMITTED',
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
        h.action === 'INWARD_ASSIGNED' &&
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
      if (h.action === 'APPROVED' && parts.length === 0) {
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
  entries: NotesheetHistoryEntry[],
  role: RoleCode,
): NotesheetHistoryEntry | null {
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (
      entry.fromRole === role &&
      entry.action !== 'CREATED' &&
      entry.action !== 'UPDATED' &&
      entry.action !== 'INWARD_ASSIGNED'
    ) {
      if (
        (entry.action === 'SUBMITTED' || entry.action === 'RESUBMITTED') &&
        role !== 'FACULTY'
      ) {
        continue;
      }
      return entry;
    }
  }
  return null;
}
