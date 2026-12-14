import {
  Building2,
  GraduationCap,
  Loader2,
  Mail,
  UserCheck,
  UserCircle2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../shared/components';
import { studentApi, type StudentPortalProfile } from './student.api';

export function StudentDashboardPage() {
  const [data, setData] = useState<StudentPortalProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    studentApi
      .getDashboard()
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load student dashboard',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-12 text-xs text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
        Loading student dashboard...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
        {error ?? 'Unable to load student dashboard'}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Compact Student Summary Card */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                  {data.fullName}
                </h1>
                {data.enrollmentNo && (
                  <Badge tone="blue" size="xs" rounded="md">
                    <span className="font-mono">{data.enrollmentNo}</span>
                  </Badge>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                {data.institute && (
                  <Badge tone="indigo" size="xs" rounded="md">
                    <Building2 className="mr-1 inline h-3 w-3" />
                    {data.institute.code} — {data.institute.name}
                  </Badge>
                )}
                {data.department && (
                  <Badge tone="slate" size="xs" rounded="md">
                    {data.department.code} — {data.department.name}
                  </Badge>
                )}
                {data.semester && (
                  <Badge tone="emerald" size="xs" rounded="md">
                    Semester {data.semester}
                  </Badge>
                )}
                {data.batchYear && (
                  <Badge tone="slate" size="xs" rounded="md">
                    Batch {data.batchYear}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <Link
            to="/student/profile"
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:self-auto"
          >
            <UserCircle2 className="h-3.5 w-3.5 text-blue-600" />
            View Read-Only Profile
          </Link>
        </div>
      </section>

      {/* Assigned Mentor Summary Card */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="mb-2.5 flex items-center gap-1.5 border-b border-slate-100 pb-2">
          <UserCheck className="h-4 w-4 text-emerald-600" />
          <h2 className="text-xs font-bold tracking-wider text-slate-700 uppercase">
            Assigned Faculty Mentor / Counselor
          </h2>
        </div>

        {data.mentor ? (
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Mentor Name
              </span>
              <strong className="mt-0.5 block text-slate-900">
                {data.mentor.fullName}
              </strong>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Role &amp; Department
              </span>
              <strong className="mt-0.5 block text-slate-900">
                {data.mentor.designation || data.mentor.roleName || 'Faculty Mentor'}
                {data.mentor.departmentName
                  ? ` · ${data.mentor.departmentName}`
                  : ''}
              </strong>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Official Email
              </span>
              <a
                href={`mailto:${data.mentor.email}`}
                className="mt-0.5 inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
              >
                <Mail className="h-3 w-3 shrink-0" />
                {data.mentor.email}
              </a>
            </div>
          </div>
        ) : (
          <p className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs text-slate-600">
            No faculty mentor has been assigned yet. Contact your department or administration office.
          </p>
        )}
      </section>
    </div>
  );
}
