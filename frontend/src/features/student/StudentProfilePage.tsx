import {
  Building2,
  GraduationCap,
  Info,
  Loader2,
  Lock,
  Mail,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '../../shared/components';
import { normalizeAcademicCasing } from '../../utils/formatters';
import { SelfPasswordChangeCard } from '../auth/SelfPasswordChangeCard';
import { studentApi, type StudentPortalProfile } from './student.api';

export function StudentProfilePage() {
  const [data, setData] = useState<StudentPortalProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    studentApi
      .getProfile()
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load student profile',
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
        Loading profile...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
        {error ?? 'Unable to load profile'}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Compact Read-Only Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs shadow-2xs">
        <div className="flex items-center gap-2 text-slate-700">
          <Info className="h-4 w-4 shrink-0 text-blue-600" />
          <span>
            Profile updates are managed by the University Administration Office.
          </span>
        </div>
        <Badge tone="slate" size="xs" rounded="md">
          <Lock className="mr-1 inline h-3 w-3" />
          Read-Only
        </Badge>
      </div>

      {/* Student Identity & Academic Profile */}
      <section className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="mb-2.5 flex items-center gap-2 border-b border-slate-100 pb-2">
          <GraduationCap className="h-4 w-4 text-blue-600" />
          <h1 className="text-xs font-bold tracking-wider text-slate-700 uppercase">
            Student Academic Profile
          </h1>
        </div>

        <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
            <span className="block text-[10.5px] font-medium text-slate-500">
              Full Name
            </span>
            <strong className="mt-0.5 block text-slate-900">
              {data.fullName}
            </strong>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
            <span className="block text-[10.5px] font-medium text-slate-500">
              Enrollment No.
            </span>
            <strong className="mt-0.5 block font-mono text-blue-700">
              {data.enrollmentNo || '—'}
            </strong>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
            <span className="block text-[10.5px] font-medium text-slate-500">
              Official Email
            </span>
            <strong className="mt-0.5 block break-all text-slate-900">
              {data.email}
            </strong>
          </div>

          {data.phone && (
            <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Phone Number
              </span>
              <strong className="mt-0.5 block text-slate-900 tabular-nums">
                {data.phone}
              </strong>
            </div>
          )}

          <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
            <span className="block text-[10.5px] font-medium text-slate-500">
              Institute
            </span>
            <strong className="mt-0.5 block text-slate-900">
              {data.institute
                ? `${data.institute.code} — ${normalizeAcademicCasing(data.institute.name)}`
                : '—'}
            </strong>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
            <span className="block text-[10.5px] font-medium text-slate-500">
              Department
            </span>
            <strong className="mt-0.5 block text-slate-900">
              {data.department
                ? `${data.department.code} — ${normalizeAcademicCasing(data.department.name)}`
                : '—'}
            </strong>
          </div>

          {(data.semester || data.batchYear) && (
            <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Semester &amp; Batch Year
              </span>
              <strong className="mt-0.5 block text-slate-900">
                {data.semester ? `Semester ${data.semester}` : ''}
                {data.semester && data.batchYear ? ' · ' : ''}
                {data.batchYear ? `Batch ${data.batchYear}` : ''}
              </strong>
            </div>
          )}

          {data.program && (
            <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                Program
              </span>
              <strong className="mt-0.5 block text-slate-900">
                {normalizeAcademicCasing(data.program)}
              </strong>
            </div>
          )}

          {data.university?.name && (
            <div className="rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2">
              <span className="block text-[10.5px] font-medium text-slate-500">
                University
              </span>
              <strong className="mt-0.5 inline-flex items-center gap-1 text-slate-900">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                {data.university.name}
              </strong>
            </div>
          )}
        </div>
      </section>

      {/* Assigned Mentor Info (Read-Only) */}
      <section className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="mb-2.5 flex items-center gap-2 border-b border-slate-100 pb-2">
          <UserCheck className="h-4 w-4 text-emerald-600" />
          <h2 className="text-xs font-bold tracking-wider text-slate-700 uppercase">
            Assigned Mentor Details
          </h2>
        </div>

        {data.mentor ? (
          <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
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
                Role / Department
              </span>
              <strong className="mt-0.5 block text-slate-900">
                {data.mentor.designation || data.mentor.roleName || 'Faculty Mentor'}
                {data.mentor.departmentName
                  ? ` · ${normalizeAcademicCasing(data.mentor.departmentName)}`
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
            Mentor not assigned yet &mdash; contact administration.
          </p>
        )}
      </section>

      <SelfPasswordChangeCard />
    </div>
  );
}
