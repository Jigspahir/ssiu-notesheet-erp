import type { ReactNode } from 'react';
import {
  PRIORITY_BADGE_META,
  STATUS_BADGE_META,
  type BadgeTone,
} from '../../constants/notesheet.constants';
import type { NotesheetPriority, NotesheetStatus } from '../../types/notesheet.types';

const TONE_CLASSES: Record<BadgeTone, string> = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  purple: 'bg-purple-50 text-purple-700 ring-purple-200',
};

interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  size?: 'xs' | 'sm';
  rounded?: 'full' | 'md';
  className?: string;
}

export function Badge({
  children,
  tone = 'slate',
  size = 'sm',
  rounded = 'full',
  className = '',
}: BadgeProps) {
  const sizeClass =
    size === 'xs' ? 'px-2 py-0.5 text-[11px] leading-none' : 'px-2.5 py-0.5 text-xs';
  const roundedClass = rounded === 'md' ? 'rounded-md' : 'rounded-full';
  return (
    <span
      className={`inline-flex items-center gap-1 ${roundedClass} font-medium ring-1 ring-inset ${sizeClass} ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({
  status,
  size = 'sm',
}: {
  status: NotesheetStatus;
  size?: 'xs' | 'sm';
}) {
  const meta = STATUS_BADGE_META[status];
  return (
    <Badge tone={meta.tone} size={size}>
      {meta.label}
    </Badge>
  );
}

export function PriorityBadge({
  priority,
  size = 'sm',
}: {
  priority: NotesheetPriority;
  size?: 'xs' | 'sm';
}) {
  const meta = PRIORITY_BADGE_META[priority];
  return (
    <Badge tone={meta.tone} size={size}>
      {meta.label}
    </Badge>
  );
}
