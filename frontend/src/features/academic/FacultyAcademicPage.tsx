import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  HelpCircle,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { AcademicPageHeader } from './AcademicPageHeader';
import {
  createFacultyMaterial,
  deleteFacultyMaterial,
  downloadAcademicFile,
  getFacultyAttendanceReport,
  getFacultyAttendanceSheet,
  listExtraLectureRequests,
  listFacultyAttendanceAuditLogs,
  listFacultyMaterials,
  listFacultySubjects,
  markFacultyAttendance,
  reviewExtraLectureRequest,
  submitExtraLectureRequest,
  type AcademicMaterialItem,
  type AcademicMaterialType,
  type AttendanceAuditLogItem,
  type AttendanceReportResponse,
  type AttendanceStatus,
  type ExtraLectureApprovalStatus,
  type ExtraLectureRequestItem,
  type FacultyAttendanceSheetResponse,
  type FacultySubjectItem,
} from './academic.api';

export type FacultyAcademicTab =
  | 'attendance'
  | 'materials'
  | 'report'
  | 'approvals';

interface FacultyAcademicPageProps {
  tab: FacultyAcademicTab;
}

function getIstTodayYmd(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function FacultyAcademicPage({ tab }: FacultyAcademicPageProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const hasAdminPermission = user?.role === 'ADMIN';

  const [subjects, setSubjects] = useState<FacultySubjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showMappingGuide, setShowMappingGuide] = useState(false);

  // Attendance tab state
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | ''>('');
  const [attendanceDate, setAttendanceDate] = useState(() => getIstTodayYmd());
  const [sessionSlot, setSessionSlot] = useState('LECTURE');
  const [sheet, setSheet] = useState<FacultyAttendanceSheetResponse | null>(
    null,
  );
  const [draftStatuses, setDraftStatuses] = useState<
    Record<number, AttendanceStatus>
  >({});
  const [draftRemarks, setDraftRemarks] = useState<Record<number, string>>({});
  const [isExtraLecture, setIsExtraLecture] = useState(false);
  const [extraReason, setExtraReason] = useState('');
  const [showSundayOverrideForm, setShowSundayOverrideForm] = useState(false);

  // Report & audit logs
  const [auditLogs, setAuditLogs] = useState<AttendanceAuditLogItem[]>([]);

  // Materials tab state
  const [materials, setMaterials] = useState<AcademicMaterialItem[]>([]);
  const [matSubjectFilter, setMatSubjectFilter] = useState<number | ''>('');
  const [matTypeFilter, setMatTypeFilter] = useState<AcademicMaterialType | ''>(
    '',
  );
  const [uploadSubjectId, setUploadSubjectId] = useState<number | ''>('');
  const [uploadType, setUploadType] = useState<AcademicMaterialType>('NOTE');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadDueDate, setUploadDueDate] = useState('');
  const [uploadFileUrl, setUploadFileUrl] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  // Report tab state
  const [reportSubjectId, setReportSubjectId] = useState<number | ''>('');
  const [threshold, setThreshold] = useState(75);
  const [onlyLow, setOnlyLow] = useState(false);
  const [report, setReport] = useState<AttendanceReportResponse | null>(null);

  // Extra lecture approval queue state
  const [extraRequests, setExtraRequests] = useState<ExtraLectureRequestItem[]>(
    [],
  );
  const [approvalStatusFilter, setApprovalStatusFilter] = useState<
    ExtraLectureApprovalStatus | ''
  >('');
  const [reviewRemarks, setReviewRemarks] = useState<Record<number, string>>({});

  const isHoi = user?.role === 'HOI';

  const loadSubjects = useCallback(async () => {
    if (isHoi) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await listFacultySubjects();
      setSubjects(list);
      if (list.length > 0) {
        setSelectedSubjectId((prev) => prev || list[0].id);
        setUploadSubjectId((prev) => prev || list[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load assigned academic subjects',
      );
    } finally {
      setLoading(false);
    }
  }, [isHoi]);

  useEffect(() => {
    if (isHoi && tab !== 'approvals') {
      navigate('/faculty/academic/approvals', { replace: true });
      return;
    }
    void loadSubjects();
  }, [isHoi, tab, navigate, loadSubjects]);

  const loadExtraRequests = useCallback(async () => {
    setError(null);
    try {
      const [rows, logs] = await Promise.all([
        listExtraLectureRequests(approvalStatusFilter || undefined),
        listFacultyAttendanceAuditLogs(),
      ]);
      setExtraRequests(rows);
      setAuditLogs(logs);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load extra lecture approval queue',
      );
    }
  }, [approvalStatusFilter]);

  useEffect(() => {
    if (tab === 'approvals') {
      void loadExtraRequests();
    }
  }, [tab, loadExtraRequests]);

  const loadAttendanceSheet = useCallback(async () => {
    if (!selectedSubjectId || !attendanceDate) {
      setSheet(null);
      return;
    }
    setError(null);
    try {
      const data = await getFacultyAttendanceSheet({
        subjectId: Number(selectedSubjectId),
        attendanceDate,
        sessionSlot,
      });
      setSheet(data);
      const nextStatuses: Record<number, AttendanceStatus> = {};
      const nextRemarks: Record<number, string> = {};
      for (const stu of data.students) {
        nextStatuses[stu.studentUserId] = stu.status ?? 'PRESENT';
        nextRemarks[stu.studentUserId] = stu.remarks ?? '';
      }
      setDraftStatuses(nextStatuses);
      setDraftRemarks(nextRemarks);
      setIsExtraLecture(Boolean(data.existingExtraLecture));
      setExtraReason(data.existingExtraReason ?? '');
      setShowSundayOverrideForm(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load attendance sheet',
      );
    }
  }, [selectedSubjectId, attendanceDate, sessionSlot]);

  useEffect(() => {
    if (tab === 'attendance' && selectedSubjectId) {
      void loadAttendanceSheet();
    }
  }, [tab, selectedSubjectId, loadAttendanceSheet]);

  const loadMaterials = useCallback(async () => {
    setError(null);
    try {
      const rows = await listFacultyMaterials({
        subjectId: matSubjectFilter ? Number(matSubjectFilter) : undefined,
        materialType: matTypeFilter || undefined,
      });
      setMaterials(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load materials');
    }
  }, [matSubjectFilter, matTypeFilter]);

  useEffect(() => {
    if (tab === 'materials') {
      void loadMaterials();
    }
  }, [tab, loadMaterials]);

  const loadReport = useCallback(async () => {
    setError(null);
    try {
      const [data, logs] = await Promise.all([
        getFacultyAttendanceReport({
          subjectId: reportSubjectId ? Number(reportSubjectId) : undefined,
          threshold,
          onlyLow,
        }),
        listFacultyAttendanceAuditLogs(
          reportSubjectId ? Number(reportSubjectId) : undefined,
        ),
      ]);
      setReport(data);
      setAuditLogs(logs);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load attendance report',
      );
    }
  }, [reportSubjectId, threshold, onlyLow]);

  useEffect(() => {
    if (tab === 'report') {
      void loadReport();
    }
  }, [tab, loadReport]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const countsSummary = useMemo(() => {
    if (!sheet) return { present: 0, absent: 0, od: 0 };
    let present = 0;
    let absent = 0;
    let od = 0;
    for (const stu of sheet.students) {
      const st = draftStatuses[stu.studentUserId] ?? 'PRESENT';
      if (st === 'PRESENT') present += 1;
      else if (st === 'ABSENT') absent += 1;
      else od += 1;
    }
    return { present, absent, od };
  }, [sheet, draftStatuses]);

  const activeExtraRequest = sheet?.activeExtraRequest ?? null;
  const isSundayDate = useMemo(() => {
    if (sheet?.validationRule?.isSunday !== undefined) {
      return Boolean(sheet.validationRule.isSunday);
    }
    if (sheet?.validationRule?.dayOfWeek !== undefined) {
      return sheet.validationRule.dayOfWeek === 0;
    }
    const parsed = new Date(`${attendanceDate}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.getUTCDay() === 0;
  }, [sheet, attendanceDate]);
  const isSundayWeeklyOff = isSundayDate;
  const allowSundayOverride = Boolean(
    sheet?.allow_sunday_override ??
      sheet?.validationRule?.allow_sunday_override ??
      sheet?.validationRule?.allowSundayOverride,
  );
  const isCalendarLocked = Boolean(
    sheet?.validationRule?.blocksAttendance ||
      sheet?.validationRule?.requiresExtraLecture,
  );
  const isOverrideApproved = activeExtraRequest?.status === 'APPROVED';
  const hasPendingApproval =
    activeExtraRequest?.status === 'PENDING_HOD' ||
    activeExtraRequest?.status === 'PENDING_HOI';

  const isSundayOverrideDisallowed =
    isSundayWeeklyOff && !allowSundayOverride && !isOverrideApproved;
  const requiresApprovalSubmission = isCalendarLocked && !isOverrideApproved;
  const missingApprovalReason =
    !isSundayOverrideDisallowed &&
    (requiresApprovalSubmission || isExtraLecture) &&
    extraReason.trim().length === 0;
  const disableStatusToggles =
    busy || hasPendingApproval || isSundayOverrideDisallowed;

  const handleBulkStatus = (status: AttendanceStatus) => {
    if (!sheet) return;
    const next: Record<number, AttendanceStatus> = {};
    for (const stu of sheet.students) {
      next[stu.studentUserId] = status;
    }
    setDraftStatuses(next);
  };

  const handleRequestExtraLecture = async () => {
    if (!sheet || extraReason.trim().length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const created = await submitExtraLectureRequest({
        subjectId: sheet.subject.id,
        attendanceDate,
        sessionSlot,
        reason: extraReason.trim(),
        records: sheet.students.map((stu) => ({
          studentUserId: stu.studentUserId,
          status: draftStatuses[stu.studentUserId] ?? 'PRESENT',
          remarks: draftRemarks[stu.studentUserId]?.trim() || null,
        })),
      });
      showToast(
        `Extra Lecture request #${created.id} submitted (${created.status}).`,
      );
      await loadAttendanceSheet();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to submit extra lecture approval request',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleReviewExtraRequest = async (
    requestId: number,
    action: 'APPROVE' | 'REJECT',
  ) => {
    setBusy(true);
    setError(null);
    try {
      const res = await reviewExtraLectureRequest(requestId, {
        action,
        remarks: reviewRemarks[requestId]?.trim() || null,
      });
      showToast(
        action === 'APPROVE'
          ? `Request #${res.id} updated to ${res.status}.`
          : `Request #${res.id} rejected.`,
      );
      await loadExtraRequests();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to review extra lecture request',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAttendance = async () => {
    if (!sheet || sheet.students.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await markFacultyAttendance({
        subjectId: sheet.subject.id,
        attendanceDate,
        sessionSlot,
        isExtraLecture,
        extraReason: isExtraLecture ? extraReason.trim() || null : null,
        records: sheet.students.map((stu) => ({
          studentUserId: stu.studentUserId,
          status: draftStatuses[stu.studentUserId] ?? 'PRESENT',
          remarks: draftRemarks[stu.studentUserId]?.trim() || null,
        })),
      });
      if (res.pendingApproval) {
        showToast(
          `Extra Lecture request #${res.requestId ?? ''} submitted (${res.status ?? 'PENDING_HOD'}).`,
        );
      } else {
        showToast(`Attendance saved for ${res.savedCount ?? 0} student(s).`);
      }
      setReport(null);
      setIsExtraLecture(false);
      setExtraReason('');
      await loadAttendanceSheet();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save attendance',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUploadMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadSubjectId || !uploadTitle.trim()) {
      setError('Subject and Title are required.');
      return;
    }
    if (!uploadFile && !uploadFileUrl.trim()) {
      setError('Select a file to upload or enter an http(s) link.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('subjectId', String(uploadSubjectId));
      fd.append('materialType', uploadType);
      fd.append('title', uploadTitle.trim());
      if (uploadDesc.trim()) fd.append('description', uploadDesc.trim());
      if (uploadType === 'ASSIGNMENT' && uploadDueDate) {
        fd.append('dueDate', uploadDueDate);
      }
      if (uploadFileUrl.trim()) fd.append('fileUrl', uploadFileUrl.trim());
      if (uploadFile) fd.append('file', uploadFile);

      await createFacultyMaterial(fd);
      setUploadTitle('');
      setUploadDesc('');
      setUploadDueDate('');
      setUploadFileUrl('');
      setUploadFile(null);
      await loadMaterials();
      showToast('Study material published.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to upload material',
      );
    } finally {
      setBusy(false);
    }
  };

  const activeSectionMeta = useMemo(() => {
    switch (tab) {
      case 'materials':
        return {
          title: 'Materials & Assignments',
          subtitle:
            'Academic Desk · Publish subject notes, references, and assignment briefs.',
        };
      case 'report':
        return {
          title: 'Attendance Report',
          subtitle:
            'Academic Desk · Monitor attendance percentages, low-attendance alerts, and audit logs.',
        };
      case 'approvals':
        return {
          title: 'Extra Lecture Approvals',
          subtitle:
            'Academic Desk · Track and review two-step Faculty → HOD → HOI override requests.',
        };
      case 'attendance':
      default:
        return {
          title: 'Mark Attendance',
          subtitle:
            'Academic Desk · Record session attendance against timetable and calendar rules.',
        };
    }
  }, [tab]);

  const scopeLabel = useMemo(() => {
    const unitCode =
      user?.departmentCode?.trim() ||
      user?.instituteCode?.trim() ||
      subjects[0]?.department?.code?.trim() ||
      user?.departmentName?.trim() ||
      user?.instituteName?.trim() ||
      user?.universityCode?.trim() ||
      'University';
    return unitCode;
  }, [user, subjects]);

  return (
    <div className="space-y-4">
      <AcademicPageHeader
        title={activeSectionMeta.title}
        subtitle={activeSectionMeta.subtitle}
        actions={
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Scope
            </span>
            <span className="font-semibold text-slate-900">{scopeLabel}</span>
            {user?.role && (
              <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200/80">
                {user.role}
              </span>
            )}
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
          Loading assigned subjects...
        </div>
      ) : !isHoi && tab !== 'approvals' && subjects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <div className="mx-auto flex max-w-lg flex-col items-center">
            <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-orange-50 text-orange-600">
              <BookOpen className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-semibold text-slate-900">
              No subjects mapped to your account yet
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Subjects assigned to you for this university will appear here
              automatically once mapped by your Tenant Admin.
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void loadSubjects()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setShowMappingGuide((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <HelpCircle className="h-3.5 w-3.5 text-orange-600" />
                {showMappingGuide ? 'Hide Mapping Guide' : 'View Mapping Guide'}
              </button>
              {hasAdminPermission && (
                <Link
                  to="/admin/academic/subjects"
                  className="inline-flex items-center gap-1.5 rounded-md bg-orange-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-700"
                >
                  Open Academic Setup
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>

            {showMappingGuide && (
              <div className="mt-4 w-full rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-left text-xs text-slate-600">
                <p className="mb-1.5 font-semibold text-slate-800">
                  How subject mapping works:
                </p>
                <ol className="list-inside list-decimal space-y-1 text-[11px]">
                  <li>
                    <strong>Create Batch & Enroll Students:</strong> Tenant Admin
                    sets up active batches and enrolls students in{' '}
                    <em>Academic Setup → Batches & Enrollment</em>.
                  </li>
                  <li>
                    <strong>Map Subject to Faculty:</strong> Tenant Admin adds
                    each subject under <em>Subjects & Faculty</em> and selects
                    your faculty account.
                  </li>
                  <li>
                    <strong>Refresh Academic Desk:</strong> Click{' '}
                    <strong>Refresh</strong> above to load your assigned
                    subjects for Attendance, Materials, and Reports.
                  </li>
                </ol>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 1: MARK ATTENDANCE */}
      {!loading && subjects.length > 0 && tab === 'attendance' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Subject
                </label>
                <select
                  value={selectedSubjectId}
                  onChange={(e) =>
                    setSelectedSubjectId(
                      e.target.value ? Number(e.target.value) : '',
                    )
                  }
                  className="min-w-[230px] rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name} ({s.batch.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Date
                </label>
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Session
                </label>
                <select
                  value={sessionSlot}
                  onChange={(e) => setSessionSlot(e.target.value)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="LECTURE">LECTURE</option>
                  <option value="LAB">LAB</option>
                  <option value="TUTORIAL">TUTORIAL</option>
                </select>
              </div>
            </div>

            {sheet && sheet.students.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  disabled={disableStatusToggles}
                  onClick={() => handleBulkStatus('PRESENT')}
                  className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  All Present
                </button>
                <button
                  type="button"
                  disabled={disableStatusToggles}
                  onClick={() => handleBulkStatus('ABSENT')}
                  className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  All Absent
                </button>
                {requiresApprovalSubmission ? (
                  <button
                    type="button"
                    disabled={
                      busy ||
                      hasPendingApproval ||
                      isSundayOverrideDisallowed ||
                      extraReason.trim().length === 0
                    }
                    title={
                      isSundayOverrideDisallowed
                        ? 'Disabled on Sunday unless an explicit HOI/ADMIN special schedule or calendar override is active'
                        : undefined
                    }
                    onClick={() => void handleRequestExtraLecture()}
                    className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {hasPendingApproval
                      ? `Approval Pending (${activeExtraRequest?.status})`
                      : 'Request Extra Lecture Approval'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={
                      busy || (isExtraLecture && extraReason.trim().length === 0)
                    }
                    onClick={handleSaveAttendance}
                    className="inline-flex items-center gap-1 rounded-md bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {sheet.alreadyMarked ? 'Update Attendance' : 'Save Attendance'}
                  </button>
                )}
              </div>
            )}
          </div>

          {sheet && (
            <>
              {(sheet.validationRule?.blocksAttendance ||
                sheet.validationRule?.requiresExtraLecture) && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    isOverrideApproved
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : sheet.validationRule?.blocksAttendance
                        ? 'border-rose-200 bg-rose-50 text-rose-800'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-start gap-2">
                      {isOverrideApproved ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      ) : sheet.validationRule?.blocksAttendance ? (
                        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      )}
                      <span>
                        {isOverrideApproved
                          ? `Extra Lecture Approved by HOI (${activeExtraRequest?.hoiReviewerName ?? 'HOI'}). Attendance saving is unlocked for "${activeExtraRequest?.reason}".`
                          : sheet.validationRule.message}
                      </span>
                    </div>
                    {activeExtraRequest && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          activeExtraRequest.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : activeExtraRequest.status === 'REJECTED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {activeExtraRequest.status}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {requiresApprovalSubmission ? (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs">
                  {hasPendingApproval ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-800">
                          Request #{activeExtraRequest?.id} is{' '}
                          <span className="font-mono text-amber-700">
                            {activeExtraRequest?.status}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Reason: &ldquo;{activeExtraRequest?.reason}&rdquo;
                          {activeExtraRequest?.hodReviewerName
                            ? ` · HOD Approved (${activeExtraRequest.hodReviewerName})`
                            : ' · Awaiting Department HOD Approval'}
                        </p>
                      </div>
                      <Link
                        to="/faculty/academic/approvals"
                        className="rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-orange-700 hover:bg-orange-50"
                      >
                        View Approval Queue
                      </Link>
                    </div>
                  ) : isSundayDate && !allowSundayOverride ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>
                        <strong className="text-slate-800">
                          Sunday Weekly Off:
                        </strong>{' '}
                        Two-Step Extra Lecture Approval reason input is hidden
                        and requests are disabled unless an explicit HOI/ADMIN
                        special Sunday override is active.
                      </span>
                    </div>
                  ) : isSundayDate && allowSundayOverride && !showSundayOverrideForm ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">
                        Two-Step Extra Lecture Approval (Special Sunday Override
                        Active)
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowSundayOverrideForm(true)}
                        className="rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-orange-700 hover:bg-orange-50"
                      >
                        Add Override Reason
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-800">
                            Two-Step Extra Lecture Approval (Faculty → HOD → HOI):
                          </span>
                          {activeExtraRequest?.status === 'REJECTED' && (
                            <span className="text-[11px] font-medium text-rose-700">
                              Previous request rejected
                              {activeExtraRequest.rejectionReason
                                ? `: "${activeExtraRequest.rejectionReason}"`
                                : ''}
                            </span>
                          )}
                        </div>
                        {isSundayDate && allowSundayOverride && (
                          <button
                            type="button"
                            onClick={() => setShowSundayOverrideForm(false)}
                            className="text-[11px] font-medium text-slate-500 hover:text-slate-700"
                          >
                            Collapse
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={extraReason}
                          onChange={(e) => setExtraReason(e.target.value)}
                          placeholder="Enter justification reason (required to request HOD/HOI approval)"
                          className={`min-w-[280px] flex-1 rounded border bg-white px-2.5 py-1.5 text-xs focus:outline-none ${
                            extraReason.trim().length === 0
                              ? 'border-rose-300 focus:border-rose-500'
                              : 'border-slate-200 focus:border-orange-500'
                          }`}
                        />
                      </div>
                      {missingApprovalReason && (
                        <p className="text-[11px] font-medium text-rose-700">
                          Direct Save Attendance is disabled on locked dates. Enter
                          a reason above and click &ldquo;Request Extra Lecture
                          Approval&rdquo;.
                        </p>
                      )}
                    </>
                  )}
                </div>
              ) : (
                !isCalendarLocked && (
                  <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={isExtraLecture}
                        onChange={(e) => setIsExtraLecture(e.target.checked)}
                      />
                      Mark as Extra Lecture
                    </label>
                    {isExtraLecture && (
                      <input
                        type="text"
                        value={extraReason}
                        onChange={(e) => setExtraReason(e.target.value)}
                        placeholder="Reason required (e.g. Compensatory class)"
                        className="min-w-[260px] flex-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs"
                      />
                    )}
                  </div>
                )
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <div className="flex flex-wrap items-center gap-2">
                  <span>
                    Batch: <strong>{sheet.subject.batchName}</strong> ·{' '}
                    {sheet.alreadyMarked
                      ? 'Existing attendance loaded (editable)'
                      : 'Not marked yet for this slot'}
                  </span>
                  {(sheet.matchedSlot ?? sheet.validationRule?.matchedSlot) &&
                    (() => {
                      const slot = (sheet.matchedSlot ??
                        sheet.validationRule?.matchedSlot)!;
                      return (
                        <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-sky-800">
                          <Clock className="h-3 w-3 text-sky-600" />
                          {slot.dayOfWeek} · {slot.startTime}–{slot.endTime}
                          {slot.roomNo ? ` · Room ${slot.roomNo}` : ''}
                        </span>
                      );
                    })()}
                </div>
                <div className="flex items-center gap-3 font-semibold">
                  <span className="text-emerald-700">
                    Present: {countsSummary.present}
                  </span>
                  <span className="text-rose-700">
                    Absent: {countsSummary.absent}
                  </span>
                  <span className="text-sky-700">OD: {countsSummary.od}</span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2">Enrollment No.</th>
                      <th className="px-3 py-2">Student Name</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sheet.students.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-6 text-center text-xs text-slate-400"
                        >
                          No active students are enrolled in{' '}
                          {sheet.subject.batchName}.
                        </td>
                      </tr>
                    ) : (
                      sheet.students.map((stu) => {
                        const status =
                          draftStatuses[stu.studentUserId] ?? 'PRESENT';
                        return (
                          <tr
                            key={stu.studentUserId}
                            className="hover:bg-slate-50/60"
                          >
                            <td className="px-3 py-2 font-mono text-[11px] font-semibold text-slate-700">
                              {stu.enrollmentNo}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {stu.fullName}
                            </td>
                            <td className="px-3 py-2">
                              <div
                                className={`inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 transition ${
                                  disableStatusToggles ? 'opacity-50' : ''
                                }`}
                              >
                                {(
                                  ['PRESENT', 'ABSENT', 'OD'] as AttendanceStatus[]
                                ).map((opt) => {
                                  const active = status === opt;
                                  const activeStyle =
                                    opt === 'PRESENT'
                                      ? 'bg-emerald-600 text-white'
                                      : opt === 'ABSENT'
                                        ? 'bg-rose-600 text-white'
                                        : 'bg-sky-600 text-white';
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      disabled={disableStatusToggles}
                                      onClick={() =>
                                        setDraftStatuses((prev) => ({
                                          ...prev,
                                          [stu.studentUserId]: opt,
                                        }))
                                      }
                                      className={`rounded px-2.5 py-0.5 text-[11px] font-semibold transition disabled:cursor-not-allowed ${
                                        active
                                          ? activeStyle
                                          : 'text-slate-600 hover:bg-white'
                                      }`}
                                    >
                                      {opt}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="text"
                                disabled={disableStatusToggles}
                                value={draftRemarks[stu.studentUserId] ?? ''}
                                onChange={(e) =>
                                  setDraftRemarks((prev) => ({
                                    ...prev,
                                    [stu.studentUserId]: e.target.value,
                                  }))
                                }
                                placeholder="Optional note"
                                className="w-full min-w-[140px] rounded border border-slate-200 px-2 py-1 text-xs disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-70"
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: MATERIALS & ASSIGNMENTS */}
      {!loading && subjects.length > 0 && tab === 'materials' && (
        <div className="grid gap-4 lg:grid-cols-12">
          <form
            onSubmit={handleUploadMaterial}
            className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 text-xs lg:col-span-5"
          >
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Upload className="h-4 w-4 text-orange-600" />
              Publish Material / Assignment
            </h2>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Subject *
              </label>
              <select
                value={uploadSubjectId}
                onChange={(e) =>
                  setUploadSubjectId(
                    e.target.value ? Number(e.target.value) : '',
                  )
                }
                required
                className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name} ({s.batch.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                  Category
                </label>
                <select
                  value={uploadType}
                  onChange={(e) =>
                    setUploadType(e.target.value as AcademicMaterialType)
                  }
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="NOTE">Study Note / Slides</option>
                  <option value="ASSIGNMENT">Assignment</option>
                </select>
              </div>
              {uploadType === 'ASSIGNMENT' && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={uploadDueDate}
                    onChange={(e) => setUploadDueDate(e.target.value)}
                    className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Title *
              </label>
              <input
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Unit 2 Lecture Notes / Lab Assignment 1"
                required
                className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Instructions / Description
              </label>
              <textarea
                rows={2}
                value={uploadDesc}
                onChange={(e) => setUploadDesc(e.target.value)}
                placeholder="Key topics covered or submission guidelines..."
                className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Upload File (PDF, PPT, DOCX, ZIP — max 15 MB)
              </label>
              <input
                type="file"
                onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Or External Resource URL (optional)
              </label>
              <input
                type="url"
                value={uploadFileUrl}
                onChange={(e) => setUploadFileUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-orange-600 px-3 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
            >
              Publish Material
            </button>
          </form>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">
                Published Resources ({materials.length})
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
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} ({s.batch.code})
                    </option>
                  ))}
                </select>
                <select
                  value={matTypeFilter}
                  onChange={(e) =>
                    setMatTypeFilter(
                      e.target.value as AcademicMaterialType | '',
                    )
                  }
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                >
                  <option value="">All Types</option>
                  <option value="NOTE">Notes</option>
                  <option value="ASSIGNMENT">Assignments</option>
                </select>
              </div>
            </div>

            {materials.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center">
                <p className="text-xs font-medium text-slate-600">
                  No study materials published yet.
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Use the form on the left to attach lecture notes, slides, or
                  assignments — enrolled students will see them immediately under
                  Study Material.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {materials.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-slate-200 p-2.5 text-xs"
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
                        {m.batchName}
                        {m.dueDate ? ` · Due: ${m.dueDate}` : ''}
                        {m.fileName ? ` · File: ${m.fileName}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {m.hasDownloadableFile && (
                        <button
                          type="button"
                          onClick={() =>
                            void downloadAcademicFile(
                              `/faculty/academic/materials/${m.id}/download`,
                              m.fileName || 'material',
                            )
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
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
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-orange-700 hover:bg-orange-50"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Open
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void deleteFacultyMaterial(m.id).then(() =>
                            loadMaterials(),
                          )
                        }
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LOW-ATTENDANCE REPORT */}
      {!loading && subjects.length > 0 && tab === 'report' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={reportSubjectId}
                onChange={(e) =>
                  setReportSubjectId(
                    e.target.value ? Number(e.target.value) : '',
                  )
                }
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">All My Subjects</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name} ({s.batch.code})
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                Min %:
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={threshold}
                  onChange={(e) =>
                    setThreshold(Math.max(1, Number(e.target.value) || 75))
                  }
                  className="w-16 rounded border border-slate-200 px-2 py-1 text-xs"
                />
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={onlyLow}
                  onChange={(e) => setOnlyLow(e.target.checked)}
                />
                Only &lt;{threshold}% Defaulters
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {report && (
                <>
                  {report.hasSessions === false ||
                  (!onlyLow &&
                    report.rows.every((row) => row.totalClasses === 0)) ? (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600">
                      No sessions yet
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-700">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {report.lowCount} Low Attendance
                    </span>
                  )}
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-600">
                    {report.totalEntries} Total Rows
                  </span>
                </>
              )}
              <button
                type="button"
                disabled={!report || report.rows.length === 0}
                onClick={() => {
                  if (!report || report.rows.length === 0) return;
                  const header = [
                    'Enrollment No',
                    'Student Name',
                    'Subject Code',
                    'Subject Name',
                    'Batch',
                    'Present',
                    'OD',
                    'Absent',
                    'Attended',
                    'Total Sessions',
                    'Attendance %',
                    'Status',
                  ];
                  const csvLines = [
                    header.map(escapeCsvCell).join(','),
                    ...report.rows.map((row) =>
                      [
                        row.enrollmentNo,
                        row.studentName,
                        row.subjectCode,
                        row.subjectName,
                        row.batchName,
                        row.presentCount,
                        row.odCount,
                        row.absentCount,
                        row.attendedCount,
                        row.totalClasses,
                        row.totalClasses === 0
                          ? 'No sessions yet'
                          : `${row.percentage}%`,
                        row.totalClasses === 0
                          ? 'No sessions yet'
                          : row.isLow
                            ? `Below ${report.threshold}%`
                            : 'Eligible',
                      ]
                        .map(escapeCsvCell)
                        .join(','),
                    ),
                  ];
                  const blob = new Blob([csvLines.join('\r\n')], {
                    type: 'text/csv;charset=utf-8;',
                  });
                  const url = URL.createObjectURL(blob);
                  const anchor = document.createElement('a');
                  anchor.href = url;
                  anchor.download = `attendance_report_${getIstTodayYmd()}.csv`;
                  document.body.appendChild(anchor);
                  anchor.click();
                  anchor.remove();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2">Enrollment</th>
                  <th className="px-3 py-2">Student Name</th>
                  <th className="px-3 py-2">Subject</th>
                  <th className="px-3 py-2 text-right">Attended / Total</th>
                  <th className="px-3 py-2 text-right">OD</th>
                  <th className="px-3 py-2 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!report || report.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-6 text-center text-xs text-slate-400"
                    >
                      No attendance records match the current filters.
                    </td>
                  </tr>
                ) : (
                  report.rows.map((row) => (
                    <tr
                      key={`${row.subjectId}-${row.studentUserId}`}
                      className={row.isLow ? 'bg-rose-50/40' : 'hover:bg-slate-50'}
                    >
                      <td className="px-3 py-2 font-mono text-[11px] font-semibold text-slate-700">
                        {row.enrollmentNo}
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {row.studentName}
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-600">
                          {row.subjectCode}
                        </span>{' '}
                        <span className="text-slate-700">{row.subjectName}</span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {row.attendedCount} / {row.totalClasses}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-sky-700">
                        {row.odCount}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={`inline-flex rounded px-2 py-0.5 text-[11px] font-bold ${
                            row.totalClasses === 0
                              ? 'bg-slate-100 font-medium text-slate-500'
                              : row.isLow
                                ? 'bg-rose-100 font-mono text-rose-700'
                                : 'bg-emerald-100 font-mono text-emerald-700'
                          }`}
                        >
                          {row.totalClasses === 0
                            ? 'No sessions yet'
                            : `${row.percentage}%`}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {auditLogs.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
              <h3 className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-700 uppercase">
                Recent Attendance Audit Trail
              </h3>
              <div className="space-y-1 text-[11px] text-slate-600">
                {auditLogs.slice(0, 8).map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded bg-white px-2.5 py-1 border border-slate-100"
                  >
                    <span>
                      <strong className="font-mono text-slate-800">
                        {log.subjectCode}
                      </strong>{' '}
                      · {log.attendanceDate} ({log.sessionSlot}) ·{' '}
                      <span className="font-semibold">{log.action}</span>
                      {log.extraReason ? ` — "${log.extraReason}"` : ''}
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-500">
                      P:{log.presentCount} OD:{log.odCount} A:{log.absentCount}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: EXTRA LECTURE APPROVALS (FACULTY -> HOD -> HOI) */}
      {!loading && tab === 'approvals' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-orange-600" />
                Extra Lecture Approval Queue
              </h2>
              <p className="text-[11px] text-slate-500">
                Two-step approval workflow: Faculty → HOD (Department) → HOI
                (Institute).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={approvalStatusFilter}
                onChange={(e) =>
                  setApprovalStatusFilter(
                    e.target.value as ExtraLectureApprovalStatus | '',
                  )
                }
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">All Statuses</option>
                <option value="PENDING_HOD">Pending HOD</option>
                <option value="PENDING_HOI">Pending HOI</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </select>
              <button
                type="button"
                onClick={() => void loadExtraRequests()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>
          </div>

          {extraRequests.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500">
              No extra lecture approval requests found for your scope.
            </div>
          ) : (
            <div className="space-y-2">
              {extraRequests.map((req) => {
                const badgeCls =
                  req.status === 'APPROVED'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : req.status === 'REJECTED'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : req.status === 'PENDING_HOI'
                        ? 'bg-sky-50 text-sky-700 border-sky-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200';
                const canReview = req.canApproveAsHod || req.canApproveAsHoi;

                return (
                  <div
                    key={req.id}
                    className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/40 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-slate-500">
                            #{req.id}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-slate-800">
                            {req.subjectCode}
                          </span>
                          <span className="font-semibold text-slate-900">
                            {req.subjectName}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            {req.batchCode}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeCls}`}
                          >
                            {req.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          Faculty: <strong>{req.facultyName}</strong> · Date:{' '}
                          <span className="font-mono font-semibold">
                            {req.attendanceDate}
                          </span>{' '}
                          ({req.sessionSlot})
                          {req.departmentName ? ` · ${req.departmentName}` : ''}
                          {req.instituteName ? ` · ${req.instituteName}` : ''}
                        </p>
                        <p className="text-xs text-slate-800">
                          <strong>Reason:</strong> {req.reason}
                          {req.hasAttendanceDraft
                            ? ` (${req.draftStudentsCount} student marks attached)`
                            : ''}
                        </p>
                        {(req.hodReviewerName ||
                          req.hoiReviewerName ||
                          req.rejectionReason) && (
                          <p className="text-[11px] text-slate-500">
                            {req.hodReviewerName
                              ? `HOD (${req.hodReviewerName})${req.hodRemarks ? `: "${req.hodRemarks}"` : ' approved'}`
                              : ''}
                            {req.hoiReviewerName
                              ? ` · HOI (${req.hoiReviewerName})${req.hoiRemarks ? `: "${req.hoiRemarks}"` : ' approved'}`
                              : ''}
                            {req.rejectionReason
                              ? ` · Rejected (${req.rejectedByName ?? 'Reviewer'}): "${req.rejectionReason}"`
                              : ''}
                          </p>
                        )}
                      </div>

                      {canReview && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="text"
                            value={reviewRemarks[req.id] ?? ''}
                            onChange={(e) =>
                              setReviewRemarks((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            placeholder="Remarks (optional)"
                            className="w-44 rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleReviewExtraRequest(req.id, 'APPROVE')
                            }
                            className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {req.canApproveAsHod
                              ? 'Approve → HOI'
                              : 'Approve & Post Attendance'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleReviewExtraRequest(req.id, 'REJECT')
                            }
                            className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {auditLogs.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
              <h3 className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-700 uppercase">
                Approval & Attendance Audit Logs
              </h3>
              <div className="space-y-1 text-[11px] text-slate-600">
                {auditLogs.slice(0, 10).map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-100 bg-white px-2.5 py-1"
                  >
                    <span>
                      <strong className="font-mono text-slate-800">
                        {log.subjectCode}
                      </strong>{' '}
                      · {log.attendanceDate} ·{' '}
                      <span className="font-semibold">{log.action}</span> by{' '}
                      {log.actorName}
                      {log.extraReason ? ` — "${log.extraReason}"` : ''}
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-400">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
