import { Settings } from 'lucide-react';
import { AdminDepartmentsSettingsPanel } from '../components/AdminDepartmentsSettingsPanel';

export function AdminSettingsPage() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 shadow-2xs">
        <Settings className="h-4 w-4 text-indigo-600" />
        <div>
          <h1 className="text-sm font-bold text-slate-900">
            Organization Units &amp; System Settings
          </h1>
          <p className="text-[11px] text-slate-500">
            Dynamically create and manage Institutes, Departments, Offices,
            Branches, hierarchy links, and runtime ERP configuration.
          </p>
        </div>
      </div>

      <AdminDepartmentsSettingsPanel />
    </div>
  );
}
