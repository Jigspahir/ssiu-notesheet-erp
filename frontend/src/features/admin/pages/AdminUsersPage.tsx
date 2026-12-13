import { Users } from 'lucide-react';
import { AdminUsersPanel } from '../components/AdminUsersPanel';

export function AdminUsersPage() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 shadow-2xs">
        <Users className="h-4 w-4 text-blue-600" />
        <div>
          <h1 className="text-sm font-bold text-slate-900">
            Users &amp; Role Management
          </h1>
          <p className="text-[11px] text-slate-500">
            Create accounts, assign ERP roles &amp; departments, toggle active
            status, and reset passwords.
          </p>
        </div>
      </div>

      <AdminUsersPanel />
    </div>
  );
}
