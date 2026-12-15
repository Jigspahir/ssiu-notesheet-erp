import { ROLE_LABELS, WORKFLOW_CHAIN } from '../constants/notesheet.constants';
import type { Notesheet, NotesheetStatus, RoleCode } from '../types/notesheet.types';

export interface NotesheetRoutingStatusInfo {
  inwardState: 'INWARDED' | 'PENDING' | 'NOT_SUBMITTED';
  inwardBadgeLabel: string;
  stageBadgeLabel: string;
  channelSummary: string;
  isPostSanctionRoFollowUp: boolean;
  isBlockedFromDirectVp: boolean;
}

export function getNextSequentialRole(currentRole: RoleCode | null | undefined): RoleCode | null {
  if (!currentRole) return null;
  if (currentRole === 'ADMIN' || currentRole === 'SUPER_ADMIN') return 'HOD';
  const idx = WORKFLOW_CHAIN.indexOf(currentRole);
  if (idx < 0 || idx >= WORKFLOW_CHAIN.length - 1) {
    return null;
  }
  return WORKFLOW_CHAIN[idx + 1];
}

export function getNotesheetRoutingStatus(
  notesheet: Pick<Notesheet, 'status' | 'currentStepRole' | 'inwardNumber'>,
): NotesheetRoutingStatusInfo {
  const status: NotesheetStatus = notesheet.status;
  const isPostSanction = status === 'APPROVED' || status === 'COMPLETED';
  const isDraftOrClosed = status === 'DRAFT' || status === 'CANCELLED';

  const inwardState: NotesheetRoutingStatusInfo['inwardState'] = notesheet.inwardNumber
    ? 'INWARDED'
    : isDraftOrClosed
      ? 'NOT_SUBMITTED'
      : 'PENDING';

  const inwardBadgeLabel = notesheet.inwardNumber
    ? `Inwarded: ${notesheet.inwardNumber}`
    : isDraftOrClosed
      ? 'Not Assigned'
      : 'Inward Pending (R.O)';

  const stageBadgeLabel = isPostSanction
    ? 'RO_OFFICE (Follow-Up)'
    : notesheet.currentStepRole ?? '—';

  let channelSummary: string;
  if (isPostSanction) {
    channelSummary =
      'Sanctioned — Routed to R.O Office (Follow-up via R.O Office)';
  } else if (notesheet.currentStepRole === 'VICE_PRESIDENT') {
    channelSummary =
      'With Vice President for Final Sanction (Follow-up via R.O Office)';
  } else if (notesheet.currentStepRole === 'RO_OFFICE') {
    channelSummary = 'With R.O Office for Inward & Forwarding';
  } else if (notesheet.currentStepRole === 'HOI') {
    channelSummary = 'With HOI — Next: R.O Office for Inward & Forwarding';
  } else if (notesheet.currentStepRole === 'HOD') {
    channelSummary = 'With HOD — Next: HOI -> R.O Office (No Direct VP Bypass)';
  } else if (notesheet.currentStepRole === 'FACULTY') {
    channelSummary = `With ${ROLE_LABELS.FACULTY} — Routes sequentially via HOD -> HOI -> R.O Office`;
  } else {
    channelSummary =
      'Draft / Closed — Routes sequentially via Faculty -> HOD -> HOI -> R.O Office -> VP';
  }

  return {
    inwardState,
    inwardBadgeLabel,
    stageBadgeLabel,
    channelSummary,
    isPostSanctionRoFollowUp: isPostSanction,
    isBlockedFromDirectVp:
      notesheet.currentStepRole === 'FACULTY' ||
      notesheet.currentStepRole === 'HOD' ||
      notesheet.currentStepRole === 'HOI',
  };
}
