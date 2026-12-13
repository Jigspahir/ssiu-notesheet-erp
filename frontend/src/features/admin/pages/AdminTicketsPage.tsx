import { Ticket } from 'lucide-react';
import { AdminTicketsPanel } from '../components/AdminTicketsPanel';

export function AdminTicketsPage() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 shadow-2xs">
        <Ticket className="h-4 w-4 text-blue-600" />
        <div>
          <h1 className="text-sm font-bold text-slate-900">
            Support Tickets &amp; IT Team Work Report
          </h1>
          <p className="text-[11px] text-slate-500">
            Assign profile/assignment tickets to IT &amp; Admin staff, track
            resolutions, and export team productivity CSV reports.
          </p>
        </div>
      </div>

      <AdminTicketsPanel />
    </div>
  );
}
