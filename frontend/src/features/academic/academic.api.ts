import {
  apiRequest,
  buildApiUrl,
  getStoredToken,
  notifyUnauthorizedSession,
} from '../../services/api-client';
import { getActiveTenantSlug } from '../../utils/tenant';

export type AcademicSubjectType = 'THEORY' | 'LAB' | 'ELECTIVE' | 'PROJECT';
export type AcademicDayOfWeek =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY';
export type AcademicSessionType = 'LECTURE' | 'LAB' | 'TUTORIAL';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'OD';
export type AcademicMaterialType = 'NOTE' | 'ASSIGNMENT';
export type TimetableStatus = 'DRAFT' | 'PUBLISHED';
export type ExtraLectureApprovalStatus =
  | 'PENDING_HOD'
  | 'PENDING_HOI'
  | 'APPROVED'
  | 'REJECTED';
export type AcademicCalendarEventType =
  | 'HOLIDAY'
  | 'EXAM'
  | 'WORKING_SATURDAY'
  | 'SUNDAY_WORKING'
  | 'VACATION'
  | 'EVENT';
export type BosSyllabusStatus = 'DRAFT' | 'APPROVED' | 'ARCHIVED';

export const ACADEMIC_DAYS: readonly AcademicDayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

export interface AcademicLookupOrgUnit {
  id: number;
  code: string;
  name: string;
  type: string;
  parentId: number | null;
}

export interface AcademicLookupFaculty {
  id: number;
  fullName: string;
  email: string;
  roleCode: string | null;
  departmentId: number | null;
  departmentName: string | null;
}

export interface AcademicLookupStudent {
  id: number;
  fullName: string;
  email: string;
  enrollmentNo: string | null;
  semester: number | null;
  batchYear: string | null;
  departmentId: number | null;
  departmentName: string | null;
}

export interface AdminAcademicLookups {
  orgUnits: AcademicLookupOrgUnit[];
  facultyUsers: AcademicLookupFaculty[];
  students: AcademicLookupStudent[];
}

export interface AcademicBatchItem {
  id: number;
  universityId: number;
  departmentId: number;
  department: { id: number; code: string; name: string } | null;
  instituteId: number | null;
  institute: { id: number; code: string; name: string } | null;
  code: string;
  name: string;
  programName: string | null;
  batchYear: string | null;
  semester: number | null;
  division: string | null;
  academicYear: string | null;
  isActive: boolean;
  studentsCount: number;
  subjectsCount: number;
  createdAt: string;
}

export interface StudentEnrollmentItem {
  id: number;
  universityId: number;
  batchId: number;
  batch: { id: number; code: string; name: string };
  studentUserId: number;
  student: {
    id: number;
    fullName: string;
    email: string;
    enrollmentNo: string;
    semester: number | null;
    isActive: boolean;
  };
  mentorUserId: number | null;
  mentorUser: { id: number; fullName: string; email: string } | null;
  enrollmentNo: string;
  rollNo: string | null;
  status: string;
  createdAt: string;
}

export interface AcademicSubjectItem {
  id: number;
  universityId: number;
  batchId: number;
  batch: {
    id: number;
    code: string;
    name: string;
    semester: number | null;
    division: string | null;
  };
  departmentId: number | null;
  department: { id: number; code: string; name: string } | null;
  facultyUserId: number | null;
  facultyUser: { id: number; fullName: string; email: string } | null;
  code: string;
  name: string;
  subjectType: AcademicSubjectType;
  credits: number;
  semester: number | null;
  isActive: boolean;
  createdAt: string;
}

export interface AcademicTimetableItem {
  id: number;
  universityId: number;
  batchId: number;
  batch: { id: number; code: string; name: string };
  subjectId: number;
  subject: {
    id: number;
    code: string;
    name: string;
    subjectType: AcademicSubjectType;
  };
  facultyUserId: number | null;
  facultyUser: { id: number; fullName: string; email: string } | null;
  dayOfWeek: AcademicDayOfWeek;
  startTime: string;
  endTime: string;
  roomNo: string | null;
  roomCode?: string | null;
  sessionType: AcademicSessionType;
  slotType?: AcademicSessionType;
  version?: number;
  status?: TimetableStatus;
  isActive: boolean;
  workloadWarning?: string | null;
}

export interface AcademicCalendarEventItem {
  id: number;
  universityId: number;
  departmentId: number | null;
  department: { id: number; code: string; name: string } | null;
  title: string;
  eventType: AcademicCalendarEventType;
  startDate: string;
  endDate: string;
  blocksAttendance: boolean;
  description: string | null;
}

export interface BosSyllabusItem {
  id: number;
  subjectId: number;
  subject: { id: number; code: string; name: string };
  departmentId: number | null;
  departmentName: string | null;
  versionCode: string;
  effectiveAcademicYear: string;
  syllabusSummary: string | null;
  documentUrl: string | null;
  approvedDate: string | null;
  approvedByName: string | null;
  status: BosSyllabusStatus;
  createdAt: string;
}

export interface FacultyWorkloadSummaryResponse {
  rules: Array<{
    id: number;
    roleCode: string | null;
    facultyUserId: number | null;
    facultyUser: { id: number; fullName: string; email: string } | null;
    maxWeeklyHours: number;
    maxDailyHours: number;
  }>;
  facultySummaries: Array<{
    facultyUserId: number;
    fullName: string;
    email: string;
    roleCode: string | null;
    weeklyHours: number;
    maxWeeklyHours: number;
    exceedsLimit: boolean;
  }>;
}

export interface AttendanceAuditLogItem {
  id: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  batchName: string;
  attendanceDate: string;
  sessionSlot: string;
  action: string;
  isExtraLecture: boolean;
  extraReason: string | null;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  odCount: number;
  actorName: string;
  createdAt: string;
}

export interface FacultySubjectItem {
  id: number;
  code: string;
  name: string;
  subjectType: AcademicSubjectType;
  credits: number;
  semester: number | null;
  batchId: number;
  batch: {
    id: number;
    code: string;
    name: string;
    division: string | null;
  };
  department: { id: number; code: string; name: string } | null;
  facultyUser: { id: number; fullName: string; email: string } | null;
  enrolledStudentsCount: number;
}

export interface FacultyAttendanceSheetResponse {
  subject: {
    id: number;
    code: string;
    name: string;
    batchId: number;
    batchName: string;
  };
  attendanceDate: string;
  sessionSlot: string;
  alreadyMarked: boolean;
  existingExtraLecture?: boolean;
  existingExtraReason?: string | null;
  activeExtraRequest?: {
    id: number;
    status: ExtraLectureApprovalStatus;
    reason: string;
    hodRemarks: string | null;
    hoiRemarks: string | null;
    rejectionReason: string | null;
    hodReviewerName: string | null;
    hoiReviewerName: string | null;
  } | null;
  allow_sunday_override?: boolean;
  matchedSlot?: {
    id: number;
    dayOfWeek: AcademicDayOfWeek;
    startTime: string;
    endTime: string;
    roomNo: string | null;
    slotType: AcademicSessionType;
    version: number;
  } | null;
  nextRegularSlot?: {
    date: string;
    dayOfWeek: AcademicDayOfWeek;
    startTime: string;
    endTime: string;
    roomNo: string | null;
    slotType: AcademicSessionType;
  } | null;
  validationRule?: {
    weekday: string;
    dayOfWeek?: number;
    isSunday?: boolean;
    allowSundayOverride?: boolean;
    allow_sunday_override?: boolean;
    blocksAttendance?: boolean;
    blockingEvent: {
      title: string;
      eventType: AcademicCalendarEventType;
      blocksAttendance?: boolean;
    } | null;
    matchedSlot?: {
      id: number;
      dayOfWeek: AcademicDayOfWeek;
      startTime: string;
      endTime: string;
      roomNo: string | null;
      slotType: AcademicSessionType;
      version: number;
    } | null;
    nextRegularSlot?: {
      date: string;
      dayOfWeek: AcademicDayOfWeek;
      startTime: string;
      endTime: string;
      roomNo: string | null;
      slotType: AcademicSessionType;
    } | null;
    isUnscheduledDay: boolean;
    requiresExtraLecture: boolean;
    message: string | null;
  };
  students: Array<{
    studentUserId: number;
    fullName: string;
    email: string;
    enrollmentNo: string;
    rollNo: string | null;
    status: AttendanceStatus | null;
    remarks: string | null;
  }>;
}

export interface AttendanceReportRow {
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  batchId: number;
  batchName: string;
  studentUserId: number;
  studentName: string;
  enrollmentNo: string;
  totalClasses: number;
  presentCount: number;
  odCount: number;
  absentCount: number;
  attendedCount: number;
  percentage: number;
  isLow: boolean;
}

export interface AttendanceReportResponse {
  threshold: number;
  hasSessions?: boolean;
  totalEntries: number;
  lowCount: number;
  rows: AttendanceReportRow[];
}

export interface AcademicMaterialItem {
  id: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  batchName: string;
  materialType: AcademicMaterialType;
  title: string;
  description: string | null;
  dueDate: string | null;
  fileName: string | null;
  fileSize: number | null;
  fileUrl: string | null;
  hasDownloadableFile: boolean;
  uploadedByName: string;
  createdAt: string;
}

export interface StudentSubjectsResponse {
  batches: Array<{
    id: number;
    code: string;
    name: string;
    programName: string | null;
    semester: number | null;
    division: string | null;
    academicYear: string | null;
    departmentName: string | null;
  }>;
  subjects: Array<{
    id: number;
    code: string;
    name: string;
    subjectType: AcademicSubjectType;
    credits: number;
    semester: number | null;
    batchId: number;
    batchName: string;
    facultyName: string;
    facultyEmail: string | null;
  }>;
}

export interface StudentTimetableResponse {
  publishedVersion?: number;
  batches: Array<{
    id: number;
    code: string;
    name: string;
    publishedVersion?: number;
  }>;
  slots: Array<{
    id: number;
    dayOfWeek: AcademicDayOfWeek;
    startTime: string;
    endTime: string;
    roomNo: string | null;
    roomCode?: string | null;
    sessionType: AcademicSessionType;
    slotType?: AcademicSessionType;
    version?: number;
    status?: TimetableStatus;
    batchName: string;
    subjectId: number;
    subjectCode: string;
    subjectName: string;
    facultyName: string;
  }>;
}

export interface StudentAttendanceResponse {
  overallPercentage: number;
  totalClasses: number;
  attendedClasses: number;
  subjects: Array<{
    subjectId: number;
    code: string;
    name: string;
    facultyName: string;
    totalClasses: number;
    presentCount: number;
    odCount: number;
    absentCount: number;
    attendedCount: number;
    percentage: number;
    belowThreshold: boolean;
  }>;
  recentLogs: Array<{
    id: number;
    subjectId: number;
    subjectCode: string;
    subjectName: string;
    attendanceDate: string;
    sessionSlot: string;
    status: AttendanceStatus;
    remarks: string | null;
  }>;
}

export async function downloadAcademicFile(
  path: string,
  fallbackFilename: string,
): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(buildApiUrl(path), {
    headers: {
      'X-Tenant-Slug': getActiveTenantSlug(),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) {
    if (res.status === 401) {
      notifyUnauthorizedSession(path);
    }
    throw new Error(`Failed to download material (status ${res.status})`);
  }

  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const fileName = match?.[1] ? decodeURIComponent(match[1]) : fallbackFilename;

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

// ---------- Admin Academic API ----------
export function getAdminAcademicLookups(): Promise<AdminAcademicLookups> {
  return apiRequest<AdminAcademicLookups>('/admin/academic/lookups');
}

export function listAdminBatches(query?: {
  departmentId?: number;
  search?: string;
}): Promise<AcademicBatchItem[]> {
  return apiRequest<AcademicBatchItem[]>('/admin/academic/batches', { query });
}

export function createAdminBatch(payload: {
  departmentId: number;
  instituteId?: number | null;
  code: string;
  name: string;
  programName?: string | null;
  batchYear?: string | null;
  semester?: number | null;
  division?: string | null;
  academicYear?: string | null;
}): Promise<AcademicBatchItem> {
  return apiRequest<AcademicBatchItem>('/admin/academic/batches', {
    method: 'POST',
    body: payload,
  });
}

export function updateAdminBatch(
  id: number,
  payload: Record<string, unknown>,
): Promise<AcademicBatchItem> {
  return apiRequest<AcademicBatchItem>(`/admin/academic/batches/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteAdminBatch(id: number): Promise<{ ok: true }> {
  return apiRequest<{ ok: true }>(`/admin/academic/batches/${id}`, {
    method: 'DELETE',
  });
}

export function listAdminEnrollments(
  batchId?: number,
): Promise<StudentEnrollmentItem[]> {
  return apiRequest<StudentEnrollmentItem[]>('/admin/academic/enrollments', {
    query: batchId ? { batchId } : undefined,
  });
}

export function enrollAdminStudents(payload: {
  batchId: number;
  studentUserIds: number[];
  mentorUserId?: number | null;
  enrollmentNo?: string | null;
}): Promise<{ ok: true; enrolledCount: number; skippedCount: number }> {
  return apiRequest('/admin/academic/enrollments', {
    method: 'POST',
    body: payload,
  });
}

export function updateAdminEnrollment(
  id: number,
  payload: { mentorUserId?: number | null; enrollmentNo?: string | null },
): Promise<StudentEnrollmentItem> {
  return apiRequest<StudentEnrollmentItem>(`/admin/academic/enrollments/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteAdminEnrollment(id: number): Promise<{ ok: true }> {
  return apiRequest<{ ok: true }>(`/admin/academic/enrollments/${id}`, {
    method: 'DELETE',
  });
}

export function listAdminSubjects(query?: {
  batchId?: number;
  facultyUserId?: number;
  search?: string;
}): Promise<AcademicSubjectItem[]> {
  return apiRequest<AcademicSubjectItem[]>('/admin/academic/subjects', { query });
}

export function createAdminSubject(payload: {
  batchId: number;
  departmentId?: number | null;
  facultyUserId?: number | null;
  code: string;
  name: string;
  subjectType?: AcademicSubjectType;
  credits?: number;
  semester?: number | null;
}): Promise<AcademicSubjectItem> {
  return apiRequest<AcademicSubjectItem>('/admin/academic/subjects', {
    method: 'POST',
    body: payload,
  });
}

export function updateAdminSubject(
  id: number,
  payload: Record<string, unknown>,
): Promise<AcademicSubjectItem> {
  return apiRequest<AcademicSubjectItem>(`/admin/academic/subjects/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteAdminSubject(id: number): Promise<{ ok: true }> {
  return apiRequest<{ ok: true }>(`/admin/academic/subjects/${id}`, {
    method: 'DELETE',
  });
}

export function listAdminTimetable(query?: {
  batchId?: number;
  dayOfWeek?: AcademicDayOfWeek;
}): Promise<AcademicTimetableItem[]> {
  return apiRequest<AcademicTimetableItem[]>('/admin/academic/timetable', {
    query,
  });
}

export function createAdminTimetableSlot(payload: {
  batchId: number;
  subjectId: number;
  facultyUserId?: number | null;
  dayOfWeek: AcademicDayOfWeek;
  startTime: string;
  endTime: string;
  roomNo?: string | null;
  roomCode?: string | null;
  sessionType?: AcademicSessionType;
  slotType?: AcademicSessionType;
  status?: TimetableStatus;
}): Promise<AcademicTimetableItem> {
  return apiRequest<AcademicTimetableItem>('/admin/academic/timetable', {
    method: 'POST',
    body: payload,
  });
}

export function deleteAdminTimetableSlot(id: number): Promise<{ ok: true }> {
  return apiRequest<{ ok: true }>(`/admin/academic/timetable/${id}`, {
    method: 'DELETE',
  });
}

export function publishAdminTimetable(batchId: number): Promise<{
  ok: true;
  batchId: number;
  batchCode: string;
  version: number;
  publishedCount: number;
  notifiedStudentsCount: number;
  workloadWarnings: string[];
}> {
  return apiRequest('/admin/academic/timetable/publish', {
    method: 'POST',
    body: { batchId },
  });
}

export function listAdminCalendarEvents(): Promise<AcademicCalendarEventItem[]> {
  return apiRequest<AcademicCalendarEventItem[]>('/admin/academic/calendar');
}

export function createAdminCalendarEvent(payload: {
  departmentId?: number | null;
  title: string;
  eventType: AcademicCalendarEventType;
  startDate: string;
  endDate: string;
  blocksAttendance?: boolean;
  description?: string | null;
}): Promise<AcademicCalendarEventItem> {
  return apiRequest<AcademicCalendarEventItem>('/admin/academic/calendar', {
    method: 'POST',
    body: payload,
  });
}

export function deleteAdminCalendarEvent(id: number): Promise<{ ok: true }> {
  return apiRequest<{ ok: true }>(`/admin/academic/calendar/${id}`, {
    method: 'DELETE',
  });
}

export function listAdminBosSyllabi(
  subjectId?: number,
): Promise<BosSyllabusItem[]> {
  return apiRequest<BosSyllabusItem[]>('/admin/academic/bos-syllabus', {
    query: subjectId ? { subjectId } : undefined,
  });
}

export function createAdminBosSyllabus(payload: {
  subjectId: number;
  versionCode: string;
  effectiveAcademicYear: string;
  syllabusSummary?: string | null;
  documentUrl?: string | null;
  approvedDate?: string | null;
  approvedByName?: string | null;
  status?: BosSyllabusStatus;
}): Promise<BosSyllabusItem> {
  return apiRequest<BosSyllabusItem>('/admin/academic/bos-syllabus', {
    method: 'POST',
    body: payload,
  });
}

export function updateAdminBosSyllabus(
  id: number,
  payload: { status?: BosSyllabusStatus },
): Promise<BosSyllabusItem> {
  return apiRequest<BosSyllabusItem>(`/admin/academic/bos-syllabus/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteAdminBosSyllabus(id: number): Promise<{ ok: true }> {
  return apiRequest<{ ok: true }>(`/admin/academic/bos-syllabus/${id}`, {
    method: 'DELETE',
  });
}

export function getAdminWorkloadSummary(): Promise<FacultyWorkloadSummaryResponse> {
  return apiRequest<FacultyWorkloadSummaryResponse>('/admin/academic/workload');
}

export function upsertAdminWorkloadRule(payload: {
  roleCode?: string | null;
  facultyUserId?: number | null;
  maxWeeklyHours: number;
  maxDailyHours?: number;
}): Promise<FacultyWorkloadSummaryResponse> {
  return apiRequest<FacultyWorkloadSummaryResponse>(
    '/admin/academic/workload-rules',
    { method: 'POST', body: payload },
  );
}

export function deleteAdminWorkloadRule(id: number): Promise<{ ok: true }> {
  return apiRequest<{ ok: true }>(`/admin/academic/workload-rules/${id}`, {
    method: 'DELETE',
  });
}

// ---------- Faculty / HOD Academic API ----------
export function listFacultySubjects(): Promise<FacultySubjectItem[]> {
  return apiRequest<FacultySubjectItem[]>('/faculty/academic/subjects');
}

export function getFacultyAttendanceSheet(query: {
  subjectId: number;
  attendanceDate: string;
  sessionSlot?: string;
}): Promise<FacultyAttendanceSheetResponse> {
  return apiRequest<FacultyAttendanceSheetResponse>(
    '/faculty/academic/attendance/sheet',
    { query },
  );
}

export function markFacultyAttendance(payload: {
  subjectId: number;
  attendanceDate: string;
  sessionSlot?: string;
  isExtraLecture?: boolean;
  extraReason?: string | null;
  records: Array<{
    studentUserId: number;
    status: AttendanceStatus;
    remarks?: string | null;
  }>;
}): Promise<{
  ok: true;
  savedCount?: number;
  pendingApproval?: boolean;
  status?: ExtraLectureApprovalStatus;
  requestId?: number;
}> {
  return apiRequest('/faculty/academic/attendance', {
    method: 'POST',
    body: payload,
  });
}

export interface ExtraLectureRequestItem {
  id: number;
  universityId: number;
  instituteId: number | null;
  instituteName: string | null;
  departmentId: number | null;
  departmentName: string | null;
  batchId: number;
  batchCode: string;
  batchName: string;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  facultyUserId: number;
  facultyName: string;
  facultyEmail: string;
  attendanceDate: string;
  sessionSlot: string;
  lockType: string;
  reason: string;
  status: ExtraLectureApprovalStatus;
  hasAttendanceDraft: boolean;
  draftStudentsCount: number;
  hodUserId: number | null;
  hodReviewerName: string | null;
  hodRemarks: string | null;
  hodReviewedAt: string | null;
  hoiUserId: number | null;
  hoiReviewerName: string | null;
  hoiRemarks: string | null;
  hoiReviewedAt: string | null;
  rejectedByName: string | null;
  rejectionReason: string | null;
  rejectedAt: string | null;
  canApproveAsHod: boolean;
  canApproveAsHoi: boolean;
  createdAt: string;
}

export function listExtraLectureRequests(
  status?: ExtraLectureApprovalStatus,
): Promise<ExtraLectureRequestItem[]> {
  return apiRequest<ExtraLectureRequestItem[]>(
    '/faculty/academic/extra-lecture-requests',
    { query: status ? { status } : undefined },
  );
}

export function submitExtraLectureRequest(payload: {
  subjectId: number;
  attendanceDate: string;
  sessionSlot?: string;
  reason: string;
  records?: Array<{
    studentUserId: number;
    status: AttendanceStatus;
    remarks?: string | null;
  }>;
}): Promise<ExtraLectureRequestItem> {
  return apiRequest<ExtraLectureRequestItem>(
    '/faculty/academic/attendance/override-request',
    { method: 'POST', body: payload },
  );
}

export function reviewExtraLectureRequest(
  id: number,
  payload: { action: 'APPROVE' | 'REJECT'; remarks?: string | null },
): Promise<ExtraLectureRequestItem> {
  return apiRequest<ExtraLectureRequestItem>(
    `/faculty/academic/extra-lecture-requests/${id}/review`,
    { method: 'PATCH', body: payload },
  );
}

export function listFacultyAttendanceAuditLogs(
  subjectId?: number,
): Promise<AttendanceAuditLogItem[]> {
  return apiRequest<AttendanceAuditLogItem[]>(
    '/faculty/academic/attendance/audit-logs',
    { query: subjectId ? { subjectId } : undefined },
  );
}

export function getFacultyAttendanceReport(query?: {
  subjectId?: number;
  batchId?: number;
  threshold?: number;
  onlyLow?: boolean;
}): Promise<AttendanceReportResponse> {
  return apiRequest<AttendanceReportResponse>(
    '/faculty/academic/attendance/report',
    { query },
  );
}

export function listFacultyMaterials(query?: {
  subjectId?: number;
  materialType?: AcademicMaterialType;
}): Promise<AcademicMaterialItem[]> {
  return apiRequest<AcademicMaterialItem[]>('/faculty/academic/materials', {
    query,
  });
}

export function createFacultyMaterial(
  formData: FormData,
): Promise<AcademicMaterialItem> {
  return apiRequest<AcademicMaterialItem>('/faculty/academic/materials', {
    method: 'POST',
    body: formData,
  });
}

export function deleteFacultyMaterial(id: number): Promise<{ ok: true }> {
  return apiRequest<{ ok: true }>(`/faculty/academic/materials/${id}`, {
    method: 'DELETE',
  });
}

// ---------- Student Academic API ----------
export function getStudentSubjects(): Promise<StudentSubjectsResponse> {
  return apiRequest<StudentSubjectsResponse>('/student/academic/subjects');
}

export function getStudentTimetable(): Promise<StudentTimetableResponse> {
  return apiRequest<StudentTimetableResponse>('/student/academic/timetable');
}

export function getStudentAttendance(): Promise<StudentAttendanceResponse> {
  return apiRequest<StudentAttendanceResponse>('/student/academic/attendance');
}

export function listStudentMaterials(query?: {
  subjectId?: number;
  materialType?: AcademicMaterialType;
}): Promise<AcademicMaterialItem[]> {
  return apiRequest<AcademicMaterialItem[]>('/student/academic/materials', {
    query,
  });
}
