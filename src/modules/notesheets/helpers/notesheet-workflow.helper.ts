import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  ACTIVE_REVIEW_STATUSES,
  NOTESHEET_WORKFLOW_ORDER,
  TERMINAL_NOTESHEET_STATUSES,
} from '../../../common/constants';
import {
  NotesheetAction,
  NotesheetRoutingMode,
  NotesheetStatus,
  RoleCode,
  WorkflowAction,
} from '../../../common/enums';
import { AuthenticatedUser } from '../../../common/interfaces';
import { WorkflowActionDto } from '../dto';
import { Notesheet } from '../entities';

export interface WorkflowTransitionPlan {
  nextStatus: NotesheetStatus;
  nextStepRole: RoleCode | null;
  fromRole: RoleCode;
  toRole: RoleCode | null;
  historyAction: NotesheetAction;
  nextVersion: number;
  requiresInwardNumber: boolean;
  isFinalApproval: boolean;
  remarks: string | null;
}

export function assertCanRouteToVicePresident(
  actorRole: RoleCode,
  targetRole: RoleCode | null,
): void {
  if (targetRole !== RoleCode.VICE_PRESIDENT) {
    return;
  }
  if (
    actorRole !== RoleCode.RO_OFFICE &&
    actorRole !== RoleCode.VICE_PRESIDENT
  ) {
    throw new ForbiddenException(
      'Routing policy violation: Notesheets must be routed through Registrar Office (RO_OFFICE) with an inward entry before reaching VICE_PRESIDENT',
    );
  }
}

export function getChainIndex(role: RoleCode): number {
  return NOTESHEET_WORKFLOW_ORDER.indexOf(role);
}

export function getInitialSubmissionTarget(
  initiatorRole: RoleCode,
  routingMode: NotesheetRoutingMode = NotesheetRoutingMode.STANDARD,
): RoleCode {
  if (routingMode === NotesheetRoutingMode.DIRECT_TO_REGISTRAR) {
    if (initiatorRole === RoleCode.VICE_PRESIDENT) {
      return RoleCode.VICE_PRESIDENT;
    }
    if (initiatorRole === RoleCode.RO_OFFICE) {
      return RoleCode.VICE_PRESIDENT;
    }
    return RoleCode.RO_OFFICE;
  }

  if (initiatorRole === RoleCode.ADMIN) {
    return RoleCode.HOD;
  }

  const index = getChainIndex(initiatorRole);
  if (index === -1) {
    throw new ForbiddenException(
      `Role '${initiatorRole}' is not permitted to submit notesheets`,
    );
  }

  // Final authority (VICE_PRESIDENT) enters at their own step for final sanction.
  if (index >= NOTESHEET_WORKFLOW_ORDER.length - 1) {
    return NOTESHEET_WORKFLOW_ORDER[NOTESHEET_WORKFLOW_ORDER.length - 1];
  }

  return NOTESHEET_WORKFLOW_ORDER[index + 1];
}

export function getNextStepRole(currentRole: RoleCode): RoleCode | null {
  const index = getChainIndex(currentRole);
  if (index === -1) {
    return null;
  }
  if (index >= NOTESHEET_WORKFLOW_ORDER.length - 1) {
    return null;
  }
  return NOTESHEET_WORKFLOW_ORDER[index + 1];
}

export function getPreviousStepRole(
  currentRole: RoleCode,
  routingMode: NotesheetRoutingMode = NotesheetRoutingMode.STANDARD,
): RoleCode {
  if (
    routingMode === NotesheetRoutingMode.DIRECT_TO_REGISTRAR &&
    currentRole === RoleCode.RO_OFFICE
  ) {
    return RoleCode.FACULTY;
  }
  const index = getChainIndex(currentRole);
  if (index <= 0) {
    return NOTESHEET_WORKFLOW_ORDER[0];
  }
  return NOTESHEET_WORKFLOW_ORDER[index - 1];
}

function requireRemarks(remarks: string | undefined, action: WorkflowAction): string {
  const trimmed = remarks?.trim();
  if (!trimmed) {
    throw new BadRequestException(
      `Remarks are mandatory when performing '${action}'`,
    );
  }
  return trimmed;
}

export function resolveWorkflowTransition(
  notesheet: Notesheet,
  actor: AuthenticatedUser,
  dto: WorkflowActionDto,
): WorkflowTransitionPlan {
  if (TERMINAL_NOTESHEET_STATUSES.has(notesheet.status)) {
    throw new BadRequestException(
      `Cannot perform '${dto.action}' on a notesheet in '${notesheet.status}' status`,
    );
  }

  if (notesheet.status === NotesheetStatus.DRAFT) {
    throw new BadRequestException(
      'Draft notesheets must be submitted before workflow actions can be performed',
    );
  }

  const currentRole = notesheet.currentStepRole;
  if (!currentRole) {
    throw new BadRequestException(
      'Notesheet does not have an active workflow step',
    );
  }

  if (
    dto.sanctionedAmount !== undefined &&
    (actor.role !== RoleCode.VICE_PRESIDENT ||
      dto.action !== WorkflowAction.APPROVE)
  ) {
    throw new ForbiddenException(
      'Only VICE_PRESIDENT can grant final sanction or set the final sanctioned amount',
    );
  }

  if (
    dto.action === WorkflowAction.FORWARD &&
    (currentRole === RoleCode.VICE_PRESIDENT ||
      actor.role === RoleCode.VICE_PRESIDENT)
  ) {
    throw new BadRequestException(
      'VICE_PRESIDENT is the final authority; FORWARD action is not allowed',
    );
  }

  if (currentRole !== actor.role) {
    throw new ForbiddenException(
      `Action requires role '${currentRole}', but current user has role '${actor.role}'`,
    );
  }

  // Step 0 (FACULTY) is strictly an initiator-owned stage, never a shared peer-approval queue.
  if (
    currentRole === RoleCode.FACULTY &&
    notesheet.initiatorUserId !== actor.userId
  ) {
    throw new ForbiddenException(
      'Only the original initiator can act on a notesheet returned to the faculty stage',
    );
  }

  // If returned back to the original initiator, force explicit revision + RESUBMIT (version bump).
  if (
    notesheet.initiatorUserId === actor.userId &&
    (notesheet.status === NotesheetStatus.CHANGES_REQUESTED ||
      notesheet.status === NotesheetStatus.REJECTED) &&
    dto.action !== WorkflowAction.RESUBMIT
  ) {
    throw new BadRequestException(
      `Action '${dto.action}' is not valid on your returned notesheet. Use RESUBMIT after corrections.`,
    );
  }

  if (dto.roInwardNumber !== undefined && actor.role !== RoleCode.RO_OFFICE) {
    throw new ForbiddenException(
      'Only Registrar Office (RO_OFFICE) is permitted to record or assign an R.O Inward Number',
    );
  }

  if (dto.targetRole !== undefined) {
    if (actor.role === RoleCode.VICE_PRESIDENT) {
      throw new ForbiddenException(
        'VICE_PRESIDENT is the final authority; forwarding target override is not permitted',
      );
    }
    if (
      dto.action !== WorkflowAction.FORWARD &&
      dto.action !== WorkflowAction.APPROVE &&
      dto.action !== WorkflowAction.RESUBMIT
    ) {
      throw new BadRequestException(
        'targetRole override is only inspected for forward or endorse actions',
      );
    }
    assertCanRouteToVicePresident(actor.role, dto.targetRole);
  }

  const trimmedRemarks = dto.remarks?.trim() || null;

  if (dto.action === WorkflowAction.RESUBMIT) {
    if (
      notesheet.status !== NotesheetStatus.CHANGES_REQUESTED &&
      notesheet.status !== NotesheetStatus.REJECTED
    ) {
      throw new BadRequestException(
        'RESUBMIT is only allowed when a notesheet is returned or rejected',
      );
    }

    const nextStep = getInitialSubmissionTarget(
      actor.role,
      notesheet.routingMode,
    );
    if (dto.targetRole !== undefined && dto.targetRole !== nextStep) {
      throw new ForbiddenException(
        `Routing policy violation: Notesheets must proceed sequentially to '${nextStep}' and cannot skip stages`,
      );
    }
    assertCanRouteToVicePresident(actor.role, nextStep);
    const hasManualInward = Boolean(dto.roInwardNumber?.trim());
    if (
      nextStep === RoleCode.VICE_PRESIDENT &&
      actor.role === RoleCode.RO_OFFICE &&
      !notesheet.inwardNumber &&
      !hasManualInward &&
      dto.autoGenerateInward === false
    ) {
      throw new BadRequestException(
        'Registrar Office (RO_OFFICE) inward entry / inward number must be recorded before forwarding to VICE_PRESIDENT',
      );
    }
    return {
      nextStatus: NotesheetStatus.SUBMITTED,
      nextStepRole: nextStep,
      fromRole: actor.role,
      toRole: nextStep,
      historyAction: NotesheetAction.RESUBMITTED,
      nextVersion: notesheet.version + 1,
      requiresInwardNumber:
        nextStep === RoleCode.VICE_PRESIDENT &&
        actor.role === RoleCode.RO_OFFICE &&
        !notesheet.inwardNumber &&
        !hasManualInward,
      isFinalApproval: false,
      remarks: trimmedRemarks,
    };
  }

  const isReturnedAtReviewerStep =
    (notesheet.status === NotesheetStatus.CHANGES_REQUESTED ||
      notesheet.status === NotesheetStatus.REJECTED) &&
    notesheet.initiatorUserId !== actor.userId;

  if (!ACTIVE_REVIEW_STATUSES.has(notesheet.status) && !isReturnedAtReviewerStep) {
    throw new BadRequestException(
      `Action '${dto.action}' is not valid in status '${notesheet.status}'. Use RESUBMIT after corrections.`,
    );
  }

  switch (dto.action) {
    case WorkflowAction.HOLD: {
      const mandatoryRemarks = requireRemarks(dto.remarks, dto.action);
      return {
        nextStatus: NotesheetStatus.ON_HOLD,
        nextStepRole: currentRole,
        fromRole: actor.role,
        toRole: currentRole,
        historyAction: NotesheetAction.HELD,
        nextVersion: notesheet.version,
        requiresInwardNumber: false,
        isFinalApproval: false,
        remarks: mandatoryRemarks,
      };
    }

    case WorkflowAction.RETURN: {
      const mandatoryRemarks = requireRemarks(dto.remarks, dto.action);
      const previousStep = getPreviousStepRole(
        currentRole,
        notesheet.routingMode,
      );
      return {
        nextStatus: NotesheetStatus.CHANGES_REQUESTED,
        nextStepRole: previousStep,
        fromRole: actor.role,
        toRole: previousStep,
        historyAction: NotesheetAction.RETURNED_FOR_REVISION,
        nextVersion: notesheet.version,
        requiresInwardNumber: false,
        isFinalApproval: false,
        remarks: mandatoryRemarks,
      };
    }

    case WorkflowAction.REJECT: {
      const mandatoryRemarks = requireRemarks(dto.remarks, dto.action);
      const previousStep = getPreviousStepRole(
        currentRole,
        notesheet.routingMode,
      );
      return {
        nextStatus: NotesheetStatus.REJECTED,
        nextStepRole: previousStep,
        fromRole: actor.role,
        toRole: previousStep,
        historyAction: NotesheetAction.REJECTED,
        nextVersion: notesheet.version,
        requiresInwardNumber: false,
        isFinalApproval: false,
        remarks: mandatoryRemarks,
      };
    }

    case WorkflowAction.FORWARD: {
      if (actor.role === RoleCode.RO_OFFICE) {
        throw new BadRequestException(
          'RO_OFFICE must use APPROVE to accept the notesheet and assign an inward number',
        );
      }
      const nextStep = getNextStepRole(currentRole);
      if (!nextStep) {
        throw new BadRequestException(
          'No next step available to forward this notesheet',
        );
      }
      if (dto.targetRole !== undefined && dto.targetRole !== nextStep) {
        throw new ForbiddenException(
          `Routing policy violation: Notesheets must route sequentially to '${nextStep}' and cannot bypass stages`,
        );
      }
      assertCanRouteToVicePresident(actor.role, nextStep);
      return {
        nextStatus: NotesheetStatus.IN_REVIEW,
        nextStepRole: nextStep,
        fromRole: actor.role,
        toRole: nextStep,
        historyAction: NotesheetAction.FORWARDED,
        nextVersion: notesheet.version,
        requiresInwardNumber: false,
        isFinalApproval: false,
        remarks: trimmedRemarks,
      };
    }

    case WorkflowAction.SEND_TO_DEPARTMENT_CHAIN: {
      if (actor.role !== RoleCode.RO_OFFICE) {
        throw new ForbiddenException(
          'Only Registrar Office (RO_OFFICE) can send a notesheet back to the Department Chain (HOD/HOI)',
        );
      }
      const mandatoryRemarks = requireRemarks(dto.remarks, dto.action);
      return {
        nextStatus: NotesheetStatus.IN_REVIEW,
        nextStepRole: RoleCode.HOD,
        fromRole: actor.role,
        toRole: RoleCode.HOD,
        historyAction: NotesheetAction.FORWARDED,
        nextVersion: notesheet.version,
        requiresInwardNumber: false,
        isFinalApproval: false,
        remarks: `Sent to Department Chain (HOD/HOI): ${mandatoryRemarks}`,
      };
    }

    case WorkflowAction.APPROVE: {
      if (actor.role === RoleCode.VICE_PRESIDENT) {
        return {
          nextStatus: NotesheetStatus.APPROVED,
          nextStepRole: null,
          fromRole: actor.role,
          toRole: RoleCode.RO_OFFICE,
          historyAction: NotesheetAction.APPROVED,
          nextVersion: notesheet.version,
          requiresInwardNumber: false,
          isFinalApproval: true,
          remarks: trimmedRemarks,
        };
      }

      const nextStep = getNextStepRole(currentRole);
      if (!nextStep) {
        throw new BadRequestException('Cannot advance beyond the final workflow step');
      }
      if (dto.targetRole !== undefined && dto.targetRole !== nextStep) {
        throw new ForbiddenException(
          `Routing policy violation: Notesheets must route sequentially to '${nextStep}' and cannot bypass stages`,
        );
      }
      assertCanRouteToVicePresident(actor.role, nextStep);

      const hasManualInward = Boolean(dto.roInwardNumber?.trim());
      if (
        nextStep === RoleCode.VICE_PRESIDENT &&
        actor.role === RoleCode.RO_OFFICE &&
        !notesheet.inwardNumber &&
        !hasManualInward &&
        dto.autoGenerateInward === false
      ) {
        throw new BadRequestException(
          'Registrar Office (RO_OFFICE) inward entry / inward number must be recorded before forwarding to VICE_PRESIDENT',
        );
      }

      return {
        nextStatus: NotesheetStatus.IN_REVIEW,
        nextStepRole: nextStep,
        fromRole: actor.role,
        toRole: nextStep,
        historyAction: NotesheetAction.ENDORSED,
        nextVersion: notesheet.version,
        requiresInwardNumber:
          nextStep === RoleCode.VICE_PRESIDENT &&
          actor.role === RoleCode.RO_OFFICE &&
          !notesheet.inwardNumber &&
          !hasManualInward,
        isFinalApproval: false,
        remarks: trimmedRemarks,
      };
    }
  }
}
