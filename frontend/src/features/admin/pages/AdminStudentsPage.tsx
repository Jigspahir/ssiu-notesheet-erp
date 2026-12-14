import { GraduationCap } from 'lucide-react';
import { AdminStudentsPanel } from '../components/AdminStudentsPanel';

export function AdminStudentsPage() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 shadow-2xs">
        <GraduationCap className="h-4 w-4 text-blue-600" />
        <div>
          <h1 className="text-sm font-bold text-slate-900">
            Student Management &amp; Bulk Import
          </h1>
          <p className="text-[11px] text-slate-500">
            Create students, bulk import via CSV template, edit profiles,
            assign faculty mentors, and activate/deactivate accounts.
          </p>
        </div>
      </div>

      <AdminStudentsPanel />
    </div>
  );
}
