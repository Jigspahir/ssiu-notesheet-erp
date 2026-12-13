import { Check, PauseCircle } from 'lucide-react';
import {
  ROLE_LABELS,
  WORKFLOW_CHAIN,
} from '../../../constants/notesheet.constants';
import type { NotesheetStatus, RoleCode } from '../../../types/notesheet.types';
import { getNotesheetRoutingStatus } from '../../../utils/routing-status';

interface WorkflowStepperProps {
  currentStepRole: RoleCode | null;
  status: NotesheetStatus;
  inwardNumber?: string | null;
  variant?: 'horizontal' | 'vertical';
}

export function WorkflowStepper({
  currentStepRole,
  status,
  inwardNumber,
  variant = 'horizontal',
}: WorkflowStepperProps) {
  const currentIdx = currentStepRole
    ? WORKFLOW_CHAIN.indexOf(currentStepRole)
    : -1;
  const isCompleted = status === 'APPROVED' || status === 'COMPLETED';
  const routingInfo = getNotesheetRoutingStatus({
    status,
    currentStepRole,
    inwardNumber: inwardNumber ?? null,
  });

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
      <p className="mb-2.5 text-[11px] font-bold tracking-wider text-slate-600 uppercase">
        Approval Chain Progress
      </p>
      <div
        className={
          variant === 'vertical'
            ? 'space-y-2'
            : 'grid grid-cols-1 gap-2 sm:grid-cols-5'
        }
      >
        {WORKFLOW_CHAIN.map((role, index) => {
          const isDone = isCompleted || (currentIdx > index && currentIdx !== -1);
          const isCurrent = !isCompleted && currentStepRole === role;
          const isHeld = isCurrent && status === 'ON_HOLD';

          return (
            <div
              key={role}
              className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-xs transition ${
                isDone
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : isHeld
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : isCurrent
                      ? 'border-blue-300 bg-blue-50 text-blue-900 ring-1 ring-blue-500/20'
                      : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  isDone
                    ? 'bg-emerald-600 text-white'
                    : isHeld
                      ? 'bg-amber-600 text-white'
                      : isCurrent
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                }`}
              >
                {isDone ? (
                  <Check className="h-3 w-3" />
                ) : isHeld ? (
                  <PauseCircle className="h-3 w-3" />
                ) : (
                  index + 1
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] font-bold">{role}</p>
                <p className="truncate text-[10px] opacity-80">
                  {ROLE_LABELS[role]}
                </p>
              </div>
              {isCurrent && (
                <span className="rounded bg-white/80 px-1.5 py-0.5 text-[9.5px] font-bold uppercase">
                  {isHeld ? 'Held' : 'Active'}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div
        className={`mt-2.5 rounded-md border px-2.5 py-1.5 text-[11px] leading-snug ${
          isCompleted
            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
            : 'border-slate-200 bg-slate-50 text-slate-600'
        }`}
      >
        <span className="font-semibold">
          {isCompleted ? 'R.O Post-VP Processing: ' : 'Official Channel: '}
        </span>
        {routingInfo.channelSummary}
        {inwardNumber ? ` · Inwarded: ${inwardNumber}` : ''}
      </div>
    </div>
  );
}
