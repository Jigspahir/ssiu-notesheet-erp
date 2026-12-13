import { ScrollText } from 'lucide-react';
import { AdminLogsPanel } from '../components/AdminLogsPanel';

export function AdminLogsPage() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 shadow-2xs">
        <ScrollText className="h-4 w-4 text-emerald-600" />
        <div>
          <h1 className="text-sm font-bold text-slate-900">
            Audit Logs &amp; Notesheet History Monitor
          </h1>
          <p className="text-[11px] text-slate-500">
            Inspect authentication events, admin mutations, and workflow
            revision diffs across the university.
          </p>
        </div>
      </div>

      <AdminLogsPanel />
    </div>
  );
}
