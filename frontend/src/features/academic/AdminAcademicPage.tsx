import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Layers,
  Plus,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AcademicPageHeader } from './AcademicPageHeader';
import {
  ACADEMIC_DAYS,
  createAdminBatch,
  createAdminBosSyllabus,
  createAdminCalendarEvent,
  createAdminSubject,
  createAdminTimetableSlot,
  deleteAdminBatch,
  deleteAdminBosSyllabus,
  deleteAdminCalendarEvent,
  deleteAdminEnrollment,
  deleteAdminSubject,
  deleteAdminTimetableSlot,
  deleteAdminWorkloadRule,
  enrollAdminStudents,
  getAdminAcademicLookups,
  getAdminWorkloadSummary,
  listAdminBatches,
  listAdminBosSyllabi,
  listAdminCalendarEvents,
  listAdminEnrollments,
  listAdminSubjects,
  listAdminTimetable,
  publishAdminTimetable,
  updateAdminBosSyllabus,
  updateAdminEnrollment,
  updateAdminSubject,
  upsertAdminWorkloadRule,
  type AcademicBatchItem,
  type AcademicCalendarEventItem,
  type AcademicCalendarEventType,
  type AcademicDayOfWeek,
  type AcademicSessionType,
  type AcademicSubjectItem,
  type AcademicSubjectType,
  type AcademicTimetableItem,
  type AdminAcademicLookups,
  type BosSyllabusItem,
  type BosSyllabusStatus,
  type FacultyWorkloadSummaryResponse,
  type StudentEnrollmentItem,
  type TimetableStatus,
} from './academic.api';

export type AdminAcademicTab =
  | 'batches'
  | 'subjects'
  | 'enrollments'
  | 'timetable'
  | 'calendar'
  | 'governance';

interface AdminAcademicPageProps {
  tab: AdminAcademicTab;
}

export function AdminAcademicPage({ tab }: AdminAcademicPageProps) {
  const navigate = useNavigate();

  const [lookups, setLookups] = useState<AdminAcademicLookups>({
    orgUnits: [],
    facultyUsers: [],
    students: [],
  });
  const [batches, setBatches] = useState<AcademicBatchItem[]>([]);
  const [enrollments, setEnrollments] = useState<StudentEnrollmentItem[]>([]);
  const [subjects, setSubjects] = useState<AcademicSubjectItem[]>([]);
  const [timetable, setTimetable] = useState<AcademicTimetableItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Filters
  const [batchSearch, setBatchSearch] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState<number | ''>('');
  const [subjectBatchFilter, setSubjectBatchFilter] = useState<number | ''>('');
  const [subjectSearch, setSubjectSearch] = useState('');
  const [ttBatchFilter, setTtBatchFilter] = useState<number | ''>('');
  const [ttDayFilter, setTtDayFilter] = useState<AcademicDayOfWeek | ''>('');

  // Batch create form
  const [showBatchForm, setShowBatchForm] = useState(false);
  const [batchDeptId, setBatchDeptId] = useState<number | ''>('');
  const [batchCode, setBatchCode] = useState('');
  const [batchName, setBatchName] = useState('');
  const [batchProgram, setBatchProgram] = useState('');
  const [batchYear, setBatchYear] = useState('2026-27');
  const [batchSem, setBatchSem] = useState<string>('1');
  const [batchDivision, setBatchDivision] = useState('A');

  // Enrollment state
  const [studentFilter, setStudentFilter] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);
  const [enrollMentorId, setEnrollMentorId] = useState<number | ''>('');
  const [enrollNoOverride, setEnrollNoOverride] = useState('');

  // Subject create form
  const [showSubjectForm, setShowSubjectForm] = useState(false);
  const [subjBatchId, setSubjBatchId] = useState<number | ''>('');
  const [subjCode, setSubjCode] = useState('');
  const [subjName, setSubjName] = useState('');
  const [subjType, setSubjType] = useState<AcademicSubjectType>('THEORY');
  const [subjCredits, setSubjCredits] = useState('4');
  const [subjFacultyId, setSubjFacultyId] = useState<number | ''>('');

  // Timetable create form
  const [showTtForm, setShowTtForm] = useState(false);
  const [ttBatchId, setTtBatchId] = useState<number | ''>('');
  const [ttSubjectId, setTtSubjectId] = useState<number | ''>('');
  const [ttDay, setTtDay] = useState<AcademicDayOfWeek>('MONDAY');
  const [ttStart, setTtStart] = useState('09:30');
  const [ttEnd, setTtEnd] = useState('10:30');
  const [ttRoom, setTtRoom] = useState('');
  const [ttSessionType, setTtSessionType] =
    useState<AcademicSessionType>('LECTURE');
  const [ttStatus, setTtStatus] = useState<TimetableStatus>('DRAFT');
  const [ttWarnings, setTtWarnings] = useState<string[]>([]);

  // Academic Calendar state
  const [calendarEvents, setCalendarEvents] = useState<
    AcademicCalendarEventItem[]
  >([]);
  const [calTitle, setCalTitle] = useState('');
  const [calType, setCalType] =
    useState<AcademicCalendarEventType>('HOLIDAY');
  const [calStartDate, setCalStartDate] = useState('');
  const [calEndDate, setCalEndDate] = useState('');
  const [calDeptId, setCalDeptId] = useState<number | ''>('');

  // BoS Syllabus & Workload state
  const [bosList, setBosList] = useState<BosSyllabusItem[]>([]);
  const [bosSubjectId, setBosSubjectId] = useState<number | ''>('');
  const [bosVersion, setBosVersion] = useState('BOS-2026-V1');
  const [bosYear, setBosYear] = useState('2026-27');
  const [bosSummary, setBosSummary] = useState('');
  const [bosStatus, setBosStatus] = useState<BosSyllabusStatus>('APPROVED');
  const [workloadSummary, setWorkloadSummary] =
    useState<FacultyWorkloadSummaryResponse | null>(null);
  const [wlFacultyId, setWlFacultyId] = useState<number | ''>('');
  const [wlRoleCode, setWlRoleCode] = useState<string>('FACULTY');
  const [wlMaxWeekly, setWlMaxWeekly] = useState('18');
  const [wlMaxDaily, setWlMaxDaily] = useState('6');

  const departments = useMemo(
    () => lookups.orgUnits.filter((u) => u.type === 'DEPARTMENT'),
    [lookups.orgUnits],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [lkp, bList, sList, tList] = await Promise.all([
        getAdminAcademicLookups(),
        listAdminBatches(),
        listAdminSubjects(),
        listAdminTimetable(),
      ]);
      setLookups(lkp);
      setBatches(bList);
      setSubjects(sList);
      setTimetable(tList);

      if (bList.length > 0) {
        setSelectedBatchId((prev) => prev || bList[0].id);
        setSubjBatchId((prev) => prev || bList[0].id);
        setTtBatchId((prev) => prev || bList[0].id);
      }
      if (!batchDeptId && lkp.orgUnits.length > 0) {
        const firstDept =
          lkp.orgUnits.find((u) => u.type === 'DEPARTMENT') ?? lkp.orgUnits[0];
        if (firstDept) setBatchDeptId(firstDept.id);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load academic setup',
      );
    } finally {
      setLoading(false);
    }
  }, [batchDeptId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadEnrollments = useCallback(async (batchId: number | '') => {
    if (!batchId) {
      setEnrollments([]);
      return;
    }
    try {
      const rows = await listAdminEnrollments(batchId);
      setEnrollments(rows);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load batch enrollments',
      );
    }
  }, []);

  useEffect(() => {
    if (tab === 'calendar') {
      void listAdminCalendarEvents().then(setCalendarEvents).catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load calendar');
      });
    }
    if (tab === 'governance') {
      void Promise.all([
        listAdminBosSyllabi().then(setBosList),
        getAdminWorkloadSummary().then(setWorkloadSummary),
      ]).catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load governance');
      });
    }
  }, [tab]);

  useEffect(() => {
    if ((tab === 'enrollments' || tab === 'batches') && selectedBatchId) {
      void loadEnrollments(selectedBatchId);
    }
  }, [tab, selectedBatchId, loadEnrollments]);

  const enrolledStudentIdSet = useMemo(
    () => new Set(enrollments.map((e) => e.studentUserId)),
    [enrollments],
  );

  const availableStudents = useMemo(() => {
    const q = studentFilter.trim().toLowerCase();
    return lookups.students.filter((stu) => {
      if (enrolledStudentIdSet.has(stu.id)) return false;
      if (!q) return true;
      return (
        stu.fullName.toLowerCase().includes(q) ||
        stu.email.toLowerCase().includes(q) ||
        (stu.enrollmentNo ?? '').toLowerCase().includes(q)
      );
    });
  }, [lookups.students, enrolledStudentIdSet, studentFilter]);

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter(
      (b) =>
        b.code.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        (b.department?.name ?? '').toLowerCase().includes(q),
    );
  }, [batches, batchSearch]);

  const filteredSubjects = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    return subjects.filter((s) => {
      if (subjectBatchFilter && s.batchId !== subjectBatchFilter) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        (s.facultyUser?.fullName ?? '').toLowerCase().includes(q)
      );
    });
  }, [subjects, subjectBatchFilter, subjectSearch]);

  const filteredTimetable = useMemo(() => {
    return timetable.filter((slot) => {
      if (ttBatchFilter && slot.batchId !== ttBatchFilter) return false;
      if (ttDayFilter && slot.dayOfWeek !== ttDayFilter) return false;
      return true;
    });
  }, [timetable, ttBatchFilter, ttDayFilter]);

  const ttSubjectsForBatch = useMemo(() => {
    if (!ttBatchId) return subjects;
    return subjects.filter((s) => s.batchId === ttBatchId);
  }, [subjects, ttBatchId]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchDeptId || !batchCode.trim() || !batchName.trim()) {
      setError('Department, Batch Code, and Batch Name are required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await createAdminBatch({
        departmentId: Number(batchDeptId),
        code: batchCode.trim(),
        name: batchName.trim(),
        programName: batchProgram.trim() || null,
        academicYear: batchYear.trim() || null,
        semester: batchSem ? Number(batchSem) : null,
        division: batchDivision.trim() || null,
      });
      setBatchCode('');
      setBatchName('');
      setShowBatchForm(false);
      await loadAll();
      setSelectedBatchId(created.id);
      showToast(`Batch ${created.code} created.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create batch');
    } finally {
      setBusy(false);
    }
  };

  const handleEnrollStudents = async () => {
    if (!selectedBatchId || selectedStudentIds.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await enrollAdminStudents({
        batchId: Number(selectedBatchId),
        studentUserIds: selectedStudentIds,
        mentorUserId: enrollMentorId ? Number(enrollMentorId) : null,
        enrollmentNo:
          selectedStudentIds.length === 1 && enrollNoOverride.trim()
            ? enrollNoOverride.trim()
            : null,
      });
      setSelectedStudentIds([]);
      setEnrollNoOverride('');
      await Promise.all([
        loadEnrollments(selectedBatchId),
        listAdminBatches().then(setBatches),
      ]);
      showToast(`Enrolled ${res.enrolledCount} student(s).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enrollment failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignEnrollmentMentor = async (
    enrollmentId: number,
    mentorIdStr: string,
  ) => {
    setBusy(true);
    setError(null);
    try {
      await updateAdminEnrollment(enrollmentId, {
        mentorUserId: mentorIdStr ? Number(mentorIdStr) : null,
      });
      await loadEnrollments(selectedBatchId);
      showToast('Student mentor updated.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update mentor',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjBatchId || !subjCode.trim() || !subjName.trim()) {
      setError('Batch, Subject Code, and Subject Name are required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await createAdminSubject({
        batchId: Number(subjBatchId),
        facultyUserId: subjFacultyId ? Number(subjFacultyId) : null,
        code: subjCode.trim(),
        name: subjName.trim(),
        subjectType: subjType,
        credits: Number(subjCredits) || 4,
      });
      setSubjCode('');
      setSubjName('');
      setShowSubjectForm(false);
      await Promise.all([
        listAdminSubjects().then(setSubjects),
        listAdminBatches().then(setBatches),
      ]);
      showToast('Subject created and mapped.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create subject');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignFaculty = async (
    subjectId: number,
    facultyUserId: string,
  ) => {
    setBusy(true);
    setError(null);
    try {
      await updateAdminSubject(subjectId, {
        facultyUserId: facultyUserId ? Number(facultyUserId) : null,
      });
      const updated = await listAdminSubjects();
      setSubjects(updated);
      showToast('Faculty mapping updated.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to assign faculty',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTimetableSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ttBatchId || !ttSubjectId) {
      setError('Batch and Subject are required for a timetable slot.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await createAdminTimetableSlot({
        batchId: Number(ttBatchId),
        subjectId: Number(ttSubjectId),
        dayOfWeek: ttDay,
        startTime: ttStart,
        endTime: ttEnd,
        roomNo: ttRoom.trim() || null,
        roomCode: ttRoom.trim() || null,
        sessionType: ttSessionType,
        slotType: ttSessionType,
        status: ttStatus,
      });
      setTtRoom('');
      setShowTtForm(false);
      setTimetable(await listAdminTimetable());
      if (created.workloadWarning) {
        setTtWarnings([created.workloadWarning]);
      } else {
        setTtWarnings([]);
      }
      showToast(
        ttStatus === 'PUBLISHED'
          ? 'Timetable slot published and notifications dispatched.'
          : 'Draft timetable slot saved.',
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to add timetable slot',
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePublishTimetable = async () => {
    const targetBatchId = ttBatchFilter || ttBatchId || batches[0]?.id;
    if (!targetBatchId) {
      setError('Select a batch to publish its timetable.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await publishAdminTimetable(Number(targetBatchId));
      setTimetable(await listAdminTimetable());
      setTtWarnings(res.workloadWarnings ?? []);
      showToast(
        `Published ${res.batchCode} timetable v${res.version} (${res.publishedCount} slots, ${res.notifiedStudentsCount} student(s) notified).`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to publish timetable',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCalendarEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calTitle.trim() || !calStartDate || !calEndDate) {
      setError('Event title, start date, and end date are required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await createAdminCalendarEvent({
        departmentId: calDeptId ? Number(calDeptId) : null,
        title: calTitle.trim(),
        eventType: calType,
        startDate: calStartDate,
        endDate: calEndDate,
      });
      setCalTitle('');
      setCalendarEvents(await listAdminCalendarEvents());
      showToast('Academic calendar event added.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to add calendar event',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBosSyllabus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bosSubjectId || !bosVersion.trim() || !bosYear.trim()) {
      setError('Subject, Version Code, and Academic Year are required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await createAdminBosSyllabus({
        subjectId: Number(bosSubjectId),
        versionCode: bosVersion.trim(),
        effectiveAcademicYear: bosYear.trim(),
        syllabusSummary: bosSummary.trim() || null,
        status: bosStatus,
      });
      setBosSummary('');
      setBosList(await listAdminBosSyllabi());
      showToast('BoS syllabus version recorded.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save BoS syllabus',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUpsertWorkloadRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const updated = await upsertAdminWorkloadRule({
        facultyUserId: wlFacultyId ? Number(wlFacultyId) : null,
        roleCode: wlFacultyId ? null : wlRoleCode || null,
        maxWeeklyHours: Number(wlMaxWeekly) || 18,
        maxDailyHours: Number(wlMaxDaily) || 6,
      });
      setWorkloadSummary(updated);
      showToast('Faculty workload rule saved.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save workload rule',
      );
    } finally {
      setBusy(false);
    }
  };

  const activeBatch = batches.find((b) => b.id === Number(selectedBatchId));

  return (
    <div className="space-y-4">
      <AcademicPageHeader
        title="Academic Setup"
        subtitle="Manage academic batches, student enrollments, subject-faculty mapping, and weekly timetables."
        actions={
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1">
            {[
              {
                key: 'batches' as const,
                label: 'Batches / Divisions',
                icon: Layers,
                to: '/admin/academic/batches',
              },
              {
                key: 'subjects' as const,
                label: 'Subjects & Faculty',
                icon: BookOpen,
                to: '/admin/academic/subjects',
              },
              {
                key: 'enrollments' as const,
                label: 'Student Enrollment',
                icon: Users,
                to: '/admin/academic/enrollments',
              },
              {
                key: 'timetable' as const,
                label: 'Weekly Timetable',
                icon: CalendarClock,
                to: '/admin/academic/timetable',
              },
              {
                key: 'calendar' as const,
                label: 'Academic Calendar',
                icon: CalendarDays,
                to: '/admin/academic/calendar',
              },
              {
                key: 'governance' as const,
                label: 'BoS & Workload',
                icon: ClipboardList,
                to: '/admin/academic/governance',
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
      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          Loading academic configuration...
        </div>
      ) : null}

      {/* TAB 1: BATCHES & DIVISIONS */}
      {!loading && tab === 'batches' && (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="relative min-w-[220px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={batchSearch}
                onChange={(e) => setBatchSearch(e.target.value)}
                placeholder="Search batches by code, name, or department..."
                className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-800 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowBatchForm((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md bg-orange-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
            >
              <Plus className="h-3.5 w-3.5" />
              New Batch
            </button>
          </div>

          {showBatchForm && (
            <form
              onSubmit={handleCreateBatch}
              className="mb-3 grid gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs sm:grid-cols-6"
            >
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Org Unit / Department *
                </label>
                <select
                  value={batchDeptId}
                  onChange={(e) =>
                    setBatchDeptId(e.target.value ? Number(e.target.value) : '')
                  }
                  required
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Select Department</option>
                  {(departments.length > 0 ? departments : lookups.orgUnits).map(
                    (d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Batch Code *
                </label>
                <input
                  value={batchCode}
                  onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
                  placeholder="CE-2026-S7-A"
                  required
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Batch Name *
                </label>
                <input
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  placeholder="B.Tech CE Sem-7 Div A"
                  required
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Program
                </label>
                <input
                  value={batchProgram}
                  onChange={(e) => setBatchProgram(e.target.value)}
                  placeholder="B.Tech CE"
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Semester
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={batchSem}
                  onChange={(e) => setBatchSem(e.target.value)}
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Division
                </label>
                <input
                  value={batchDivision}
                  onChange={(e) => setBatchDivision(e.target.value.toUpperCase())}
                  placeholder="A"
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Academic Year
                </label>
                <input
                  value={batchYear}
                  onChange={(e) => setBatchYear(e.target.value)}
                  placeholder="2026-27"
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div className="flex items-end justify-end gap-2 sm:col-span-3">
                <button
                  type="button"
                  onClick={() => setShowBatchForm(false)}
                  className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  Save Batch
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Batch Code & Name</th>
                  <th className="px-3 py-2">Org Unit</th>
                  <th className="px-3 py-2">Program · Sem · Div</th>
                  <th className="px-3 py-2">Academic Year</th>
                  <th className="px-3 py-2 text-right">Students / Subjects</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBatches.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-6 text-center text-xs text-slate-400"
                    >
                      No academic batches created yet. Click{' '}
                      <strong>New Batch</strong> to create your first
                      class/division.
                    </td>
                  </tr>
                ) : (
                  filteredBatches.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2">
                        <div className="font-mono text-[11px] font-bold text-slate-700">
                          {b.code}
                        </div>
                        <div className="font-semibold text-slate-900">
                          {b.name}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {b.department?.name ?? '—'}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-slate-600">
                        {b.programName || '—'} · Sem {b.semester ?? '—'} · Div{' '}
                        {b.division || '—'}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-600">
                        {b.academicYear || '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[11px] text-slate-700">
                        {b.studentsCount} Students · {b.subjectsCount} Subjects
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBatchId(b.id);
                              navigate('/admin/academic/enrollments');
                            }}
                            className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-orange-700 hover:bg-orange-50"
                          >
                            Enroll
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete batch ${b.code}?`)) {
                                void deleteAdminBatch(b.id).then(() => {
                                  if (selectedBatchId === b.id) {
                                    setSelectedBatchId('');
                                  }
                                  void loadAll();
                                });
                              }
                            }}
                            title="Delete Batch"
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: STUDENT ENROLLMENT */}
      {!loading && tab === 'enrollments' && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left: Multi-Select Student Picker */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 lg:col-span-5">
            <div className="border-b border-slate-100 pb-2">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <UserPlus className="h-4 w-4 text-orange-600" />
                Assign Students to Batch
              </h2>
              <p className="text-[11px] text-slate-500">
                Select a target batch, optional mentor, and check students below.
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Target Batch *
                </label>
                <select
                  value={selectedBatchId}
                  onChange={(e) => {
                    setSelectedBatchId(
                      e.target.value ? Number(e.target.value) : '',
                    );
                    setSelectedStudentIds([]);
                  }}
                  className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">Select Batch</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Faculty Mentor (optional)
                </label>
                <select
                  value={enrollMentorId}
                  onChange={(e) =>
                    setEnrollMentorId(
                      e.target.value ? Number(e.target.value) : '',
                    )
                  }
                  className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">Use Student&apos;s Default / None</option>
                  {lookups.facultyUsers.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.fullName} ({f.roleCode})
                    </option>
                  ))}
                </select>
              </div>

              {selectedStudentIds.length === 1 && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Enrollment No. Override (optional)
                  </label>
                  <input
                    type="text"
                    value={enrollNoOverride}
                    onChange={(e) =>
                      setEnrollNoOverride(e.target.value.toUpperCase())
                    }
                    placeholder="Auto from student account if blank"
                    className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              )}

              <div className="pt-1">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700">
                    Available Students ({availableStudents.length})
                  </span>
                  {availableStudents.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const visibleIds = availableStudents
                          .slice(0, 50)
                          .map((s) => s.id);
                        const allSelected = visibleIds.every((id) =>
                          selectedStudentIds.includes(id),
                        );
                        setSelectedStudentIds(allSelected ? [] : visibleIds);
                      }}
                      className="text-[11px] font-semibold text-orange-700 hover:underline"
                    >
                      Toggle All Visible
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={studentFilter}
                  onChange={(e) => setStudentFilter(e.target.value)}
                  placeholder="Search name, enrollment no, or email..."
                  className="mb-2 w-full rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs focus:border-orange-500 focus:bg-white focus:outline-none"
                />
                <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-1.5">
                  {!activeBatch ? (
                    <p className="py-4 text-center text-[11px] text-slate-400">
                      Select a batch above first.
                    </p>
                  ) : availableStudents.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-slate-400">
                      All active students matching filter are already enrolled.
                    </p>
                  ) : (
                    availableStudents.slice(0, 50).map((stu) => {
                      const checked = selectedStudentIds.includes(stu.id);
                      return (
                        <label
                          key={stu.id}
                          className="flex cursor-pointer items-center justify-between gap-2 rounded bg-white px-2 py-1.5 text-xs hover:bg-orange-50/50"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedStudentIds((prev) =>
                                  e.target.checked
                                    ? [...prev, stu.id]
                                    : prev.filter((id) => id !== stu.id),
                                )
                              }
                            />
                            <span className="font-mono text-[11px] font-semibold text-slate-600">
                              {stu.enrollmentNo ?? `ID:${stu.id}`}
                            </span>
                            <span className="truncate font-medium text-slate-800">
                              {stu.fullName}
                            </span>
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {stu.departmentName ?? ''}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={
                  busy || !activeBatch || selectedStudentIds.length === 0
                }
                onClick={handleEnrollStudents}
                className="w-full rounded-md bg-orange-600 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                Enroll Selected ({selectedStudentIds.length})
              </button>
            </div>
          </div>

          {/* Right: Enrolled Students Table */}
          <div className="rounded-xl border border-slate-200 bg-white p-3 lg:col-span-7">
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div>
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Users className="h-4 w-4 text-orange-600" />
                  Enrolled Roster
                </h2>
                <p className="text-[11px] text-slate-500">
                  {activeBatch
                    ? `${activeBatch.code} — ${activeBatch.name}`
                    : 'Select a batch to view enrolled students'}
                </p>
              </div>
              {activeBatch && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  {enrollments.length} Enrolled
                </span>
              )}
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">Enrollment No.</th>
                    <th className="px-3 py-2">Student</th>
                    <th className="px-3 py-2">Mentor</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!activeBatch ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3 py-6 text-center text-xs text-slate-400"
                      >
                        Create or select a batch to manage student enrollments.
                      </td>
                    </tr>
                  ) : enrollments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3 py-6 text-center text-xs text-slate-400"
                      >
                        No students enrolled in this batch yet.
                      </td>
                    </tr>
                  ) : (
                    enrollments.map((enr) => (
                      <tr key={enr.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-mono text-[11px] font-semibold text-slate-700">
                          {enr.enrollmentNo}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900">
                            {enr.student.fullName}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {enr.student.email}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <select
                            value={enr.mentorUserId ?? ''}
                            disabled={busy}
                            onChange={(e) =>
                              void handleAssignEnrollmentMentor(
                                enr.id,
                                e.target.value,
                              )
                            }
                            className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800"
                          >
                            <option value="">Unassigned</option>
                            {lookups.facultyUsers.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.fullName}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void deleteAdminEnrollment(enr.id).then(() => {
                                void loadEnrollments(selectedBatchId);
                                void listAdminBatches().then(setBatches);
                              })
                            }
                            className="rounded px-2 py-0.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SUBJECTS & FACULTY */}
      {!loading && tab === 'subjects' && (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[210px]">
                <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={subjectSearch}
                  onChange={(e) => setSubjectSearch(e.target.value)}
                  placeholder="Search subject or faculty..."
                  className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs focus:border-orange-500 focus:bg-white focus:outline-none"
                />
              </div>
              <select
                value={subjectBatchFilter}
                onChange={(e) =>
                  setSubjectBatchFilter(
                    e.target.value ? Number(e.target.value) : '',
                  )
                }
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">All Batches</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setShowSubjectForm((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md bg-orange-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Subject
            </button>
          </div>

          {showSubjectForm && (
            <form
              onSubmit={handleCreateSubject}
              className="mb-3 grid gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs sm:grid-cols-6"
            >
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Batch *
                </label>
                <select
                  value={subjBatchId}
                  onChange={(e) =>
                    setSubjBatchId(e.target.value ? Number(e.target.value) : '')
                  }
                  required
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Select Batch</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Code *
                </label>
                <input
                  value={subjCode}
                  onChange={(e) => setSubjCode(e.target.value.toUpperCase())}
                  placeholder="CS301"
                  required
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Subject Name *
                </label>
                <input
                  value={subjName}
                  onChange={(e) => setSubjName(e.target.value)}
                  placeholder="Data Structures & Algorithms"
                  required
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Type
                </label>
                <select
                  value={subjType}
                  onChange={(e) =>
                    setSubjType(e.target.value as AcademicSubjectType)
                  }
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="THEORY">THEORY</option>
                  <option value="LAB">LAB</option>
                  <option value="ELECTIVE">ELECTIVE</option>
                  <option value="PROJECT">PROJECT</option>
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Assigned Faculty
                </label>
                <select
                  value={subjFacultyId}
                  onChange={(e) =>
                    setSubjFacultyId(e.target.value ? Number(e.target.value) : '')
                  }
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Unassigned (TBA)</option>
                  {lookups.facultyUsers.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.fullName} ({f.roleCode ?? 'STAFF'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Credits
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={20}
                  value={subjCredits}
                  onChange={(e) => setSubjCredits(e.target.value)}
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div className="flex items-end justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowSubjectForm(false)}
                  className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  Save Subject
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Subject</th>
                  <th className="px-3 py-2">Batch</th>
                  <th className="px-3 py-2">Type / Credits</th>
                  <th className="px-3 py-2">Assigned Faculty</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubjects.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-3 py-6 text-center text-xs text-slate-400"
                    >
                      No subjects found. Create a batch first, then add subjects
                      and map them to faculty.
                    </td>
                  </tr>
                ) : (
                  filteredSubjects.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2">
                        <div className="font-mono text-[11px] font-bold text-slate-700">
                          {s.code}
                        </div>
                        <div className="font-medium text-slate-900">{s.name}</div>
                      </td>
                      <td className="px-3 py-2">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                          {s.batch.code}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-[11px] text-slate-600">
                        {s.subjectType} · {s.credits} Cr
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={s.facultyUserId ?? ''}
                          disabled={busy}
                          onChange={(e) =>
                            void handleAssignFaculty(s.id, e.target.value)
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800"
                        >
                          <option value="">Unassigned (TBA)</option>
                          {lookups.facultyUsers.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.fullName} ({f.roleCode})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete subject ${s.code}?`)) {
                              void deleteAdminSubject(s.id).then(() =>
                                listAdminSubjects().then(setSubjects),
                              );
                            }
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: WEEKLY TIMETABLE */}
      {!loading && tab === 'timetable' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
          {ttWarnings.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <div className="space-y-0.5">
                  {ttWarnings.map((w, idx) => (
                    <p key={idx}>{w}</p>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={ttBatchFilter}
                onChange={(e) =>
                  setTtBatchFilter(e.target.value ? Number(e.target.value) : '')
                }
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">All Batches</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
              <select
                value={ttDayFilter}
                onChange={(e) =>
                  setTtDayFilter(e.target.value as AcademicDayOfWeek | '')
                }
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">All Days (Mon–Sat)</option>
                {ACADEMIC_DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy || filteredTimetable.length === 0}
                onClick={() => void handlePublishTimetable()}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Publish Timetable{ttBatchFilter ? '' : ' (Selected/First Batch)'}
              </button>
              <button
                type="button"
                onClick={() => setShowTtForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md bg-orange-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Lecture Slot
              </button>
            </div>
          </div>

          {showTtForm && (
            <form
              onSubmit={handleCreateTimetableSlot}
              className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs sm:grid-cols-6"
            >
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Batch *
                </label>
                <select
                  value={ttBatchId}
                  onChange={(e) => {
                    const nextId = e.target.value ? Number(e.target.value) : '';
                    setTtBatchId(nextId);
                    setTtSubjectId('');
                  }}
                  required
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Select Batch</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Subject *
                </label>
                <select
                  value={ttSubjectId}
                  onChange={(e) =>
                    setTtSubjectId(e.target.value ? Number(e.target.value) : '')
                  }
                  required
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Select Subject</option>
                  {ttSubjectsForBatch.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Day
                </label>
                <select
                  value={ttDay}
                  onChange={(e) => setTtDay(e.target.value as AcademicDayOfWeek)}
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  {ACADEMIC_DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Slot Type
                </label>
                <select
                  value={ttSessionType}
                  onChange={(e) =>
                    setTtSessionType(e.target.value as AcademicSessionType)
                  }
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="LECTURE">LECTURE</option>
                  <option value="LAB">LAB</option>
                  <option value="TUTORIAL">TUTORIAL</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Start (HH:MM)
                </label>
                <input
                  type="time"
                  value={ttStart}
                  onChange={(e) => setTtStart(e.target.value)}
                  required
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  End (HH:MM)
                </label>
                <input
                  type="time"
                  value={ttEnd}
                  onChange={(e) => setTtEnd(e.target.value)}
                  required
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Room Code
                </label>
                <input
                  value={ttRoom}
                  onChange={(e) => setTtRoom(e.target.value.toUpperCase())}
                  placeholder="CR-304 / LAB-B"
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Status
                </label>
                <select
                  value={ttStatus}
                  onChange={(e) =>
                    setTtStatus(e.target.value as TimetableStatus)
                  }
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="PUBLISHED">PUBLISHED</option>
                </select>
              </div>
              <div className="flex items-end justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowTtForm(false)}
                  className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  Save Slot
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Day & Time</th>
                  <th className="px-3 py-2">Batch</th>
                  <th className="px-3 py-2">Subject</th>
                  <th className="px-3 py-2">Faculty</th>
                  <th className="px-3 py-2">Room / Slot</th>
                  <th className="px-3 py-2">Status / Ver</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTimetable.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-6 text-center text-xs text-slate-400"
                    >
                      No timetable slots scheduled yet. Add lecture or lab slots
                      above (clash checks run automatically).
                    </td>
                  </tr>
                ) : (
                  filteredTimetable.map((slot) => (
                    <tr key={slot.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2">
                        <div className="font-semibold text-slate-800">
                          {slot.dayOfWeek}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {slot.startTime} – {slot.endTime}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                          {slot.batch.code}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-mono text-[11px] font-bold text-slate-700">
                          {slot.subject.code}
                        </span>{' '}
                        <span className="font-medium text-slate-900">
                          {slot.subject.name}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {slot.facultyUser?.fullName ?? 'TBA'}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-slate-600">
                        {slot.roomCode ?? slot.roomNo ?? '—'} ·{' '}
                        {slot.slotType ?? slot.sessionType}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            slot.status === 'DRAFT'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {slot.status ?? 'PUBLISHED'} · v{slot.version ?? 1}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void deleteAdminTimetableSlot(slot.id).then(() =>
                              listAdminTimetable().then(setTimetable),
                            )
                          }
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: ACADEMIC CALENDAR */}
      {!loading && tab === 'calendar' && (
        <div className="grid gap-4 lg:grid-cols-12">
          <form
            onSubmit={handleCreateCalendarEvent}
            className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 text-xs lg:col-span-4"
          >
            <h2 className="text-sm font-bold text-slate-900">
              Add Academic Calendar Rule
            </h2>
            <p className="text-[11px] text-slate-500">
              Holidays, Exam windows, and Vacations block regular attendance
              unless Extra Lecture is marked with a reason.
            </p>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Title *
              </label>
              <input
                value={calTitle}
                onChange={(e) => setCalTitle(e.target.value)}
                placeholder="Mid-Sem Exams / Republic Day"
                required
                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Event Type
              </label>
              <select
                value={calType}
                onChange={(e) =>
                  setCalType(e.target.value as AcademicCalendarEventType)
                }
                className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="HOLIDAY">HOLIDAY (Blocks Attendance)</option>
                <option value="EXAM">EXAM (Blocks Attendance)</option>
                <option value="VACATION">VACATION (Blocks Attendance)</option>
                <option value="WORKING_SATURDAY">
                  WORKING_SATURDAY (Allows Attendance)
                </option>
                <option value="SUNDAY_WORKING">
                  SUNDAY_WORKING (Allows Sunday Override)
                </option>
                <option value="EVENT">EVENT</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Start Date *
                </label>
                <input
                  type="date"
                  value={calStartDate}
                  onChange={(e) => {
                    setCalStartDate(e.target.value);
                    if (!calEndDate) setCalEndDate(e.target.value);
                  }}
                  required
                  className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  End Date *
                </label>
                <input
                  type="date"
                  value={calEndDate}
                  onChange={(e) => setCalEndDate(e.target.value)}
                  required
                  className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Department Scope
              </label>
              <select
                value={calDeptId}
                onChange={(e) =>
                  setCalDeptId(e.target.value ? Number(e.target.value) : '')
                }
                className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">All University</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-orange-600 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              Save Calendar Event
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-3 lg:col-span-8">
            <h3 className="mb-2 text-sm font-bold text-slate-900">
              University Academic Calendar ({calendarEvents.length})
            </h3>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">Dates</th>
                    <th className="px-3 py-2">Title</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Scope</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {calendarEvents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-3 py-6 text-center text-xs text-slate-400"
                      >
                        No calendar holidays or exam schedules configured yet.
                      </td>
                    </tr>
                  ) : (
                    calendarEvents.map((ev) => (
                      <tr key={ev.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                          {ev.startDate}
                          {ev.endDate !== ev.startDate ? ` → ${ev.endDate}` : ''}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {ev.title}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              ev.blocksAttendance
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-sky-50 text-sky-700'
                            }`}
                          >
                            {ev.eventType}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {ev.department?.name ?? 'All University'}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void deleteAdminCalendarEvent(ev.id).then(() =>
                                listAdminCalendarEvents().then(
                                  setCalendarEvents,
                                ),
                              )
                            }
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: BOS SYLLABUS & FACULTY WORKLOAD */}
      {!loading && tab === 'governance' && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* BoS Syllabus Versions */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 lg:col-span-6">
            <h2 className="text-sm font-bold text-slate-900">
              BoS Syllabus Versions ({bosList.length})
            </h2>
            <form
              onSubmit={handleCreateBosSyllabus}
              className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
            >
              <div className="col-span-2">
                <select
                  value={bosSubjectId}
                  onChange={(e) =>
                    setBosSubjectId(
                      e.target.value ? Number(e.target.value) : '',
                    )
                  }
                  required
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Select Subject *</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name} ({s.batch.code})
                    </option>
                  ))}
                </select>
              </div>
              <input
                value={bosVersion}
                onChange={(e) => setBosVersion(e.target.value)}
                placeholder="Version Code (BOS-2026-V1)"
                required
                className="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
              />
              <input
                value={bosYear}
                onChange={(e) => setBosYear(e.target.value)}
                placeholder="Academic Year (2026-27)"
                required
                className="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
              />
              <select
                value={bosStatus}
                onChange={(e) =>
                  setBosStatus(e.target.value as BosSyllabusStatus)
                }
                className="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
              >
                <option value="DRAFT">DRAFT</option>
                <option value="APPROVED">APPROVED</option>
                <option value="ARCHIVED">ARCHIVED</option>
              </select>
              <button
                type="submit"
                disabled={busy}
                className="rounded bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                Add Syllabus Version
              </button>
              <textarea
                rows={2}
                value={bosSummary}
                onChange={(e) => setBosSummary(e.target.value)}
                placeholder="Revision notes / BoS resolution summary (optional)"
                className="col-span-2 rounded border border-slate-200 bg-white px-2 py-1 text-xs"
              />
            </form>

            <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-2.5 py-1.5">Subject</th>
                    <th className="px-2.5 py-1.5">Version</th>
                    <th className="px-2.5 py-1.5">Status</th>
                    <th className="px-2.5 py-1.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bosList.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3 py-5 text-center text-xs text-slate-400"
                      >
                        No BoS syllabus revisions added yet.
                      </td>
                    </tr>
                  ) : (
                    bosList.map((b) => (
                      <tr key={b.id}>
                        <td className="px-2.5 py-1.5">
                          <span className="font-mono font-semibold text-slate-700">
                            {b.subject.code}
                          </span>{' '}
                          <span className="text-slate-600">
                            ({b.effectiveAcademicYear})
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 font-mono text-[11px] font-bold">
                          {b.versionCode}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <select
                            value={b.status}
                            onChange={(e) =>
                              void updateAdminBosSyllabus(b.id, {
                                status: e.target.value as BosSyllabusStatus,
                              }).then(() => listAdminBosSyllabi().then(setBosList))
                            }
                            className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px]"
                          >
                            <option value="DRAFT">DRAFT</option>
                            <option value="APPROVED">APPROVED</option>
                            <option value="ARCHIVED">ARCHIVED</option>
                          </select>
                        </td>
                        <td className="px-2.5 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void deleteAdminBosSyllabus(b.id).then(() =>
                                listAdminBosSyllabi().then(setBosList),
                              )
                            }
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Faculty Workload Rules & Live Summary */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 lg:col-span-6">
            <h2 className="text-sm font-bold text-slate-900">
              Faculty Workload Rules & Weekly Load
            </h2>
            <form
              onSubmit={handleUpsertWorkloadRule}
              className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
            >
              <select
                value={wlFacultyId}
                onChange={(e) =>
                  setWlFacultyId(e.target.value ? Number(e.target.value) : '')
                }
                className="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
              >
                <option value="">Role Default Rule</option>
                {lookups.facultyUsers.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.fullName}
                  </option>
                ))}
              </select>
              <select
                value={wlRoleCode}
                disabled={Boolean(wlFacultyId)}
                onChange={(e) => setWlRoleCode(e.target.value)}
                className="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs disabled:opacity-50"
              >
                <option value="FACULTY">FACULTY</option>
                <option value="HOD">HOD</option>
                <option value="">All Academic Roles</option>
              </select>
              <input
                type="number"
                step="0.5"
                min={1}
                max={60}
                value={wlMaxWeekly}
                onChange={(e) => setWlMaxWeekly(e.target.value)}
                placeholder="Max Weekly Hrs"
                className="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.5"
                  min={1}
                  max={16}
                  value={wlMaxDaily}
                  onChange={(e) => setWlMaxDaily(e.target.value)}
                  placeholder="Max Daily Hrs"
                  className="w-24 rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 rounded bg-orange-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  Save Rule
                </button>
              </div>
            </form>

            {workloadSummary && workloadSummary.rules.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {workloadSummary.rules.map((r) => (
                  <span
                    key={r.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] text-slate-700"
                  >
                    {r.facultyUser?.fullName ?? r.roleCode ?? 'Default'}:{' '}
                    <strong>{r.maxWeeklyHours}h/wk</strong>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteAdminWorkloadRule(r.id).then(() =>
                          getAdminWorkloadSummary().then(setWorkloadSummary),
                        )
                      }
                      className="text-slate-400 hover:text-rose-600"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                  <tr>
                    <th className="px-2.5 py-1.5">Faculty</th>
                    <th className="px-2.5 py-1.5 text-right">Scheduled</th>
                    <th className="px-2.5 py-1.5 text-right">Limit</th>
                    <th className="px-2.5 py-1.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workloadSummary?.facultySummaries.map((fw) => (
                    <tr
                      key={fw.facultyUserId}
                      className={fw.exceedsLimit ? 'bg-amber-50/60' : ''}
                    >
                      <td className="px-2.5 py-1.5 font-medium text-slate-800">
                        {fw.fullName}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono">
                        {fw.weeklyHours}h
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono text-slate-500">
                        {fw.maxWeeklyHours}h
                      </td>
                      <td className="px-2.5 py-1.5 text-right">
                        {fw.exceedsLimit ? (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            Over Limit
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            OK
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
