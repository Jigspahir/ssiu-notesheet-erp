import type { ReactNode } from 'react';

interface AcademicPageHeaderProps {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}

export function AcademicPageHeader({
  title,
  subtitle,
  actions,
}: AcademicPageHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
      <div className="min-w-0">
        <h1 className="text-base font-bold tracking-tight text-slate-900">
          {title}
        </h1>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </div>
  );
}
