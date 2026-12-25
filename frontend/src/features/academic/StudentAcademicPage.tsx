import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Download,
  ExternalLink,
  FolderOpen,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AcademicPageHeader } from './AcademicPageHeader';
import {
  ACADEMIC_DAYS,
  downloadAcademicFile,
  getStudentAttendance,
  getStudentSubjects,
  getStudentTimetable,
  listStudentMaterials,
  type AcademicMaterialItem,
  type AcademicMaterialType,
  type StudentAttendanceResponse,
  type StudentSubjectsResponse,
  type StudentTimetableResponse,
} from './academic.api';

export type StudentAcademicTab =
  | 'subjects'
  | 'timetable'
  | 'attendance'
  | 'materials';

interface StudentAcademicPageProps {
  tab: StudentAcademicTab;
}

export function StudentAcademicPage({ tab }: StudentAcademicPageProps) {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [subjectsData, setSubjectsData] =
    useState<StudentSubjectsResponse | null>(null);
  const [timetableData, setTimetableData] =
    useState<StudentTimetableResponse | null>(null);
  const [attendanceData, setAttendanceData] =
    useState<StudentAttendanceResponse | null>(null);
  const [materials, setMaterials] = useState<AcademicMaterialItem[]>([]);
  const [matSubjectFilter, setMatSubjectFilter] = useState<number | ''>('');
  const [matTypeFilter, setMatTypeFilter] = useState<AcademicMaterialType | ''>(
    '',
  );

  const loadTabData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'subjects') {
        setSubjectsData(await getStudentSubjects());
      } else if (tab === 'timetable') {
        setTimetableData(await getStudentTimetable());
      } else if (tab === 'attendance') {
        setAttendanceData(await getStudentAttendance());
      } else {
        const [subjRes, matRes] = await Promise.all([
          getStudentSubjects(),
          listStudentMaterials({
            subjectId: matSubjectFilter ? Number(matSubjectFilter) : undefined,
            materialType: matTypeFilter || undefined,
          }),
        ]);
        setSubjectsData(subjRes);
        setMaterials(matRes);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load academic records',
      );
    } finally {
      setLoading(false);
    }
  }, [tab, matSubjectFilter, matTypeFilter]);

  useEffect(() => {
    void loadTabData();
  }, [loadTabData]);

  const timetableByDay = useMemo(() => {
    const map = new Map<string, StudentTimetableResponse['slots']>();
    for (const day of ACADEMIC_DAYS) {
      map.set(day, []);
    }
    for (const slot of timetableData?.slots ?? []) {
      const list = map.get(slot.dayOfWeek) ?? [];
      list.push(slot);
      map.set(slot.dayOfWeek, list);
    }
    return map;
  }, [timetableData]);

  return (
    <div className="space-y-4">
      <AcademicPageHeader
        title="My Academics"
        subtitle="View your enrolled subjects, weekly lecture timetable, subject-wise attendance, and study materials."
        actions={
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
            {[
              {
                key: 'subjects' as const,
                label: 'My Subjects',
                icon: BookOpen,
                to: '/student/academic/subjects',
              },
              {
                key: 'timetable' as const,
                label: 'Timetable',
                icon: CalendarDays,
                to: '/student/academic/timetable',
              },
              {
                key: 'attendance' as const,
                label: 'Attendance',
                icon: ClipboardCheck,
                to: '/student/academic/attendance',
              },
              {
                key: 'materials' as const,
                label: 'Study Material',
                icon: FolderOpen,
                to: '/student/academic/materials',
              },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    active
                      ? 'bg-orange-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        }
      />

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          Loading academic data...
        </div>
      ) : null}

      {/* MY SUBJECTS */}
      {!loading && tab === 'subjects' && subjectsData && (
        <div className="space-y-3">
          {subjectsData.batches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
              You are not enrolled in an academic batch yet. Contact your
              department administration to complete batch enrollment.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {subjectsData.batches.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <span className="font-mono font-bold text-orange-700">
                      {b.code}
                    </span>{' '}
                    <span className="font-semibold text-slate-900">
                      {b.name}
                    </span>
                    <span className="ml-2 text-[11px] text-slate-500">
                      {b.departmentName ?? ''}
                      {b.semester ? ` · Sem ${b.semester}` : ''}
                      {b.division ? ` · Div ${b.division}` : ''}
                    </span>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">Subject Name</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Credits</th>
                      <th className="px-3 py-2">Faculty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {subjectsData.subjects.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-3 py-6 text-center text-xs text-slate-400"
                        >
                          No subjects configured for your batch yet.
                        </td>
                      </tr>
                    ) : (
                      subjectsData.subjects.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 font-mono font-bold text-slate-700">
                            {s.code}
                          </td>
                          <td className="px-3 py-2 font-semibold text-slate-900">
                            {s.name}
                          </td>
                          <td className="px-3 py-2">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              {s.subjectType}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {s.credits}
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-800">
                              {s.facultyName}
                            </div>
                            {s.facultyEmail && (
                              <div className="text-[10px] text-slate-400">
                                {s.facultyEmail}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TIMETABLE */}
      {!loading && tab === 'timetable' && timetableData && (
        <div className="space-y-3">
          {timetableData.slots.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
              <span className="font-medium text-slate-700">
                Showing latest published weekly schedule
              </span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">
                Published v{timetableData.publishedVersion || 1}
              </span>
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {timetableData.slots.length === 0 ? (
              <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                No weekly timetable slots have been published for your batch
                yet.
              </div>
            ) : (
              ACADEMIC_DAYS.map((day) => {
                const slots = timetableByDay.get(day) ?? [];
                return (
                  <div
                    key={day}
                    className="rounded-xl border border-slate-200 bg-white p-3"
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase">
                        {day}
                      </h3>
                      <span className="text-[11px] font-medium text-slate-400">
                        {slots.length} slot{slots.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {slots.length === 0 ? (
                      <p className="py-3 text-center text-[11px] text-slate-400">
                        No scheduled classes
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {slots.map((slot) => (
                          <div
                            key={slot.id}
                            className="rounded-lg border border-slate-100 bg-slate-50/70 p-2 text-xs"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-mono font-bold text-orange-700">
                                {slot.startTime} – {slot.endTime}
                              </span>
                              <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                {slot.slotType ?? slot.sessionType}
                              </span>
                            </div>
                            <div className="mt-1 font-semibold text-slate-900">
                              {slot.subjectCode} · {slot.subjectName}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {slot.facultyName}
                              {(slot.roomCode ?? slot.roomNo)
                                ? ` · Room ${slot.roomCode ?? slot.roomNo}`
                                : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ATTENDANCE */}
      {!loading && tab === 'attendance' && attendanceData && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">
                Overall Attendance
              </p>
              <p
                className={`mt-1 font-mono text-2xl font-bold ${
                  attendanceData.totalClasses > 0 &&
                  attendanceData.overallPercentage < 75
                    ? 'text-rose-600'
                    : 'text-emerald-600'
                }`}
              >
                {attendanceData.totalClasses === 0
                  ? '—'
                  : `${attendanceData.overallPercentage}%`}
              </p>
              <p className="text-[11px] text-slate-500">
                Required minimum: 75%
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">
                Attended (Present + OD)
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
                {attendanceData.attendedClasses} / {attendanceData.totalClasses}
              </p>
              <p className="text-[11px] text-slate-500">Total sessions</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">
                Eligibility Status
              </p>
              {attendanceData.totalClasses === 0 ? (
                <p className="mt-1 text-xs font-medium text-slate-500">
                  No attendance recorded yet
                </p>
              ) : attendanceData.overallPercentage < 75 ? (
                <p className="mt-1 inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Below 75% Warning
                </p>
              ) : (
                <p className="mt-1 inline-flex rounded bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                  On Track (Eligible)
                </p>
              )}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Subject</th>
                  <th className="px-3 py-2">Faculty</th>
                  <th className="px-3 py-2 text-right">Present</th>
                  <th className="px-3 py-2 text-right">OD</th>
                  <th className="px-3 py-2 text-right">Absent</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attendanceData.subjects.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-6 text-center text-xs text-slate-400"
                    >
                      No subjects enrolled yet.
                    </td>
                  </tr>
                ) : (
                  attendanceData.subjects.map((subj) => (
                    <tr key={subj.subjectId} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2">
                        <span className="font-mono font-bold text-slate-700">
                          {subj.code}
                        </span>{' '}
                        <span className="font-medium text-slate-900">
                          {subj.name}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {subj.facultyName}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-emerald-700">
                        {subj.presentCount}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-sky-700">
                        {subj.odCount}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-rose-700">
                        {subj.absentCount}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {subj.totalClasses}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={`inline-flex rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                            subj.totalClasses === 0
                              ? 'bg-slate-100 text-slate-500'
                              : subj.belowThreshold
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {subj.totalClasses === 0 ? '—' : `${subj.percentage}%`}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {attendanceData.recentLogs.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <h3 className="mb-2 text-xs font-bold text-slate-800 uppercase">
                Recent Attendance Log
              </h3>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {attendanceData.recentLogs.slice(0, 12).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between rounded border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-800">
                        {log.subjectCode} · {log.attendanceDate}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {log.sessionSlot}
                        {log.remarks ? ` · ${log.remarks}` : ''}
                      </div>
                    </div>
                    <span
                      className={`ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        log.status === 'PRESENT'
                          ? 'bg-emerald-100 text-emerald-700'
                          : log.status === 'OD'
                            ? 'bg-sky-100 text-sky-700'
                            : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {log.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* STUDY MATERIAL */}
      {!loading && tab === 'materials' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900">
              Notes & Assignments ({materials.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={matSubjectFilter}
                onChange={(e) =>
                  setMatSubjectFilter(
                    e.target.value ? Number(e.target.value) : '',
                  )
                }
                className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              >
                <option value="">All Subjects</option>
                {subjectsData?.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
              <select
                value={matTypeFilter}
                onChange={(e) =>
                  setMatTypeFilter(e.target.value as AcademicMaterialType | '')
                }
                className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              >
                <option value="">All Types</option>
                <option value="NOTE">Study Notes</option>
                <option value="ASSIGNMENT">Assignments</option>
              </select>
            </div>
          </div>

          {materials.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              No study materials or assignments uploaded for your batch yet.
            </p>
          ) : (
            <div className="space-y-2">
              {materials.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          m.materialType === 'ASSIGNMENT'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {m.materialType}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-slate-600">
                        {m.subjectCode}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {m.title}
                      </span>
                    </div>
                    {m.description && (
                      <p className="mt-1 text-[11px] text-slate-600">
                        {m.description}
                      </p>
                    )}
                    <p className="mt-1 text-[10px] text-slate-400">
                      By {m.uploadedByName}
                      {m.dueDate ? ` · Due Date: ${m.dueDate}` : ''}
                      {m.fileName ? ` · File: ${m.fileName}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {m.hasDownloadableFile && (
                      <button
                        type="button"
                        onClick={() =>
                          void downloadAcademicFile(
                            `/student/academic/materials/${m.id}/download`,
                            m.fileName || 'study-material',
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-orange-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-orange-700"
                      >
                        <Download className="h-3 w-3" />
                        Download
                      </button>
                    )}
                    {m.fileUrl && (
                      <a
                        href={m.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-orange-700 hover:bg-orange-50"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Open Link
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
