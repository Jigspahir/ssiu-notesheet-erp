import { BarChart3 } from 'lucide-react';
import { AdminReportsPanel } from '../components/AdminReportsPanel';

export function AdminReportsPage() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 shadow-2xs print:hidden">
        <BarChart3 className="h-4 w-4 text-blue-600" />
        <div>
          <h1 className="text-sm font-bold text-slate-900">
            Admin Activity, Login &amp; Change Reports
          </h1>
          <p className="text-[11px] text-slate-500">
            Review per-user login frequency, full audit &amp; notesheet change
            history, and export PDF/CSV reports.
          </p>
        </div>
      </div>

      <AdminReportsPanel />
    </div>
  );
}
