import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  Loader2,
  Plus,
  Search,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Upload,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import {
  Badge,
  DataGrid,
  Modal,
  type DataGridColumn,
} from '../../../shared/components';
import type { CredentialCsvRow } from '../../../types/notesheet.types';
import { useDebouncedValue } from '../../../utils/use-debounced-value';
import {
  adminApi,
  type AdminDepartmentRecord,
  type AdminSafeStudent,
  type AdminSafeStudentMentor,
  type BulkStudentImportSummary,
} from '../api/admin.api';
import { CredentialsReadyBanner } from './CredentialsReadyBanner';

interface StudentFormState {
  mode: 'create' | 'edit';
  studentId?: number;
  fullName: string;
  enrollmentNo: string;
  email: string;
  phone: string;
  instituteId: string;
  departmentId: string;
  semester: string;
  batchYear: string;
  program: string;
  counselorId: string;
  password: string;
  isActive: boolean;
}

const INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none';

function createEmptyStudentForm(): StudentFormState {
  return {
    mode: 'create',
    fullName: '',
    enrollmentNo: '',
    email: '',
    phone: '',
    instituteId: '',
    departmentId: '',
    semester: '',
    batchYear: '',
    program: '',
    counselorId: '',
    password: '',
    isActive: true,
  };
}

interface AdminStudentsPanelProps {
  onMutated?: () => void;
}

export function AdminStudentsPanel({ onMutated }: AdminStudentsPanelProps) {
  const [students, setStudents] = useState<AdminSafeStudent[]>([]);
  const [departments, setDepartments] = useState<AdminDepartmentRecord[]>([]);
  const [mentors, setMentors] = useState<AdminSafeStudentMentor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [instituteFilter, setInstituteFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'true' | 'false'>('');
  const [mentorFilter, setMentorFilter] = useState<
    '' | 'UNASSIGNED' | 'ASSIGNED' | 'INACTIVE'
  >('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<StudentFormState>(createEmptyStudentForm);
  const [saving, setSaving] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [confirmToggleTarget, setConfirmToggleTarget] =
    useState<AdminSafeStudent | null>(null);

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState<AdminSafeStudent | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);
  const [resettingPw, setResettingPw] = useState(false);
  const [resetPwError, setResetPwError] = useState<string | null>(null);
  const [credentialsBanner, setCredentialsBanner] = useState<CredentialCsvRow[]>(
    [],
  );

  // Bulk import state
  const [importOpen, setImportOpen] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] =
    useState<BulkStudentImportSummary | null>(null);

  const loadLookups = useCallback(async () => {
    try {
      const [depts, mentorList] = await Promise.all([
        adminApi.listDepartments(),
        adminApi.listStudentMentors(),
      ]);
      setDepartments(depts);
      setMentors(mentorList);
    } catch {
      // Surface main errors in table loader
    }
  }, []);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listStudents({
        search: debouncedSearch.trim() || undefined,
        instituteId: instituteFilter ? Number(instituteFilter) : undefined,
        departmentId: deptFilter ? Number(deptFilter) : undefined,
        isActive:
          statusFilter === '' ? undefined : statusFilter === 'true',
        mentorStatus: mentorFilter || undefined,
        page,
        limit: 25,
      });
      setStudents(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load students',
      );
    } finally {
      setLoading(false);
    }
  }, [
    debouncedSearch,
    deptFilter,
    instituteFilter,
    mentorFilter,
    page,
    statusFilter,
  ]);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const instituteOptions = useMemo(
    () =>
      departments.filter(
        (d) =>
          d.type === 'INSTITUTE' &&
          (d.isActive || String(d.id) === form.instituteId),
      ),
    [departments, form.instituteId],
  );

  const departmentOptions = useMemo(
    () =>
      departments.filter(
        (d) =>
          d.type === 'DEPARTMENT' &&
          (d.isActive || String(d.id) === form.departmentId),
      ),
    [departments, form.departmentId],
  );

  const openCreateModal = () => {
    setFormError(null);
    setForm(createEmptyStudentForm());
    setModalOpen(true);
    void loadLookups();
  };

  const openEditModal = useCallback(
    (s: AdminSafeStudent) => {
      setFormError(null);
      setForm({
        mode: 'edit',
        studentId: s.id,
        fullName: s.fullName,
        enrollmentNo: s.enrollmentNo ?? '',
        email: s.email,
        phone: s.phone ?? '',
        instituteId: s.instituteId ? String(s.instituteId) : '',
        departmentId: s.departmentId ? String(s.departmentId) : '',
        semester: s.semester ? String(s.semester) : '',
        batchYear: s.batchYear ?? '',
        program: s.program ?? '',
        counselorId: s.counselorId ? String(s.counselorId) : '',
        password: '',
        isActive: s.isActive,
      });
      setModalOpen(true);
      void loadLookups();
    },
    [loadLookups],
  );

  const handleToggleActive = useCallback(
    async (s: AdminSafeStudent) => {
      setTogglingId(s.id);
      setError(null);
      setNotice(null);
      try {
        const updated = await adminApi.updateStudent(s.id, {
          isActive: !s.isActive,
        });
        setStudents((prev) =>
          prev.map((row) => (row.id === updated.id ? updated : row)),
        );
        setConfirmToggleTarget(null);
        setNotice(
          `${updated.fullName} (${updated.enrollmentNo ?? updated.email}) is now ${updated.isActive ? 'Active' : 'Deactivated'}.`,
        );
        void loadLookups();
        onMutated?.();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to update student status',
        );
      } finally {
        setTogglingId(null);
      }
    },
    [loadLookups, onMutated],
  );

  const handleGenerateResetStudentPw = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$';
    let pw = '';
    for (let i = 0; i < 12; i += 1) {
      pw += chars[Math.floor(Math.random() * chars.length)];
    }
    setResetPasswordValue(pw);
    setShowResetPw(true);
    setResetPwError(null);
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    const trimmedPw = resetPasswordValue.trim();
    if (trimmedPw && trimmedPw.length < 6) {
      setResetPwError('New password must be at least 6 characters.');
      return;
    }

    setResettingPw(true);
    setResetPwError(null);
    setError(null);
    setNotice(null);
    try {
      const updated = await adminApi.updateStudent(resetTarget.id, {
        password: trimmedPw || undefined,
        autoGeneratePassword: !trimmedPw,
      });
      if (updated.credential) {
        setCredentialsBanner([updated.credential]);
      }
      setResetTarget(null);
      setResetPasswordValue('');
      setNotice(
        `Password reset and audit logged for ${updated.fullName} (${updated.enrollmentNo ?? updated.email}).`,
      );
    } catch (err) {
      setResetPwError(
        err instanceof Error ? err.message : 'Failed to reset student password',
      );
    } finally {
      setResettingPw(false);
    }
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.fullName.trim() || !form.enrollmentNo.trim() || !form.email.trim()) {
      setFormError('Full name, enrollment number, and email are required.');
      return;
    }
    if (form.mode === 'create' && form.password.trim() && form.password.trim().length < 6) {
      setFormError('Password must be at least 6 characters when provided.');
      return;
    }
    if (form.mode === 'edit' && form.password && form.password.length < 6) {
      setFormError('New password must be at least 6 characters.');
      return;
    }

    const parsedSemester = form.semester.trim()
      ? Number(form.semester.trim())
      : null;
    if (
      parsedSemester !== null &&
      (!Number.isInteger(parsedSemester) ||
        parsedSemester < 1 ||
        parsedSemester > 12)
    ) {
      setFormError('Semester must be between 1 and 12.');
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      if (form.mode === 'create') {
        const created = await adminApi.createStudent({
          fullName: form.fullName.trim(),
          enrollmentNo: form.enrollmentNo.trim().toUpperCase(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim() || null,
          instituteId: form.instituteId ? Number(form.instituteId) : null,
          departmentId: form.departmentId ? Number(form.departmentId) : null,
          semester: parsedSemester,
          batchYear: form.batchYear.trim() || null,
          program: form.program.trim() || null,
          counselorId: form.counselorId ? Number(form.counselorId) : null,
          password: form.password.trim() || undefined,
          autoGeneratePassword: !form.password.trim(),
          isActive: form.isActive,
        });
        if (created.credential) {
          setCredentialsBanner([created.credential]);
        }
        setNotice(
          `Created student ${created.fullName} (${created.enrollmentNo}).`,
        );
      } else if (form.studentId) {
        const updated = await adminApi.updateStudent(form.studentId, {
          fullName: form.fullName.trim(),
          enrollmentNo: form.enrollmentNo.trim().toUpperCase(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim() || null,
          instituteId: form.instituteId ? Number(form.instituteId) : null,
          departmentId: form.departmentId ? Number(form.departmentId) : null,
          semester: parsedSemester,
          batchYear: form.batchYear.trim() || null,
          program: form.program.trim() || null,
          counselorId: form.counselorId ? Number(form.counselorId) : null,
          isActive: form.isActive,
          password: form.password.trim() ? form.password.trim() : undefined,
        });
        setNotice(
          `Updated student ${updated.fullName} (${updated.enrollmentNo}).`,
        );
      }
      setModalOpen(false);
      await loadStudents();
      void loadLookups();
      onMutated?.();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save student',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRunImport = async () => {
    if (!csvFile) {
      setImportError('Please select a .csv file to upload.');
      return;
    }
    setImporting(true);
    setImportError(null);
    setImportResult(null);
    try {
      const summary = await adminApi.bulkImportStudentsCsv(csvFile);
      setImportResult(summary);
      if (summary.createdCredentials && summary.createdCredentials.length > 0) {
        setCredentialsBanner(summary.createdCredentials);
      }
      setNotice(
        `Bulk import finished: ${summary.createdCount} created, ${summary.skippedCount} skipped, ${summary.errorCount} error(s).`,
      );
      await loadStudents();
      void loadLookups();
      onMutated?.();
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Bulk CSV import failed',
      );
    } finally {
      setImporting(false);
    }
  };

  const columns = useMemo<Array<DataGridColumn<AdminSafeStudent>>>(
    () => [
      {
        key: 'enrollmentNo',
        header: 'Enrollment No.',
        render: (row) => (
          <span className="font-mono text-[11.5px] font-bold text-blue-700">
            {row.enrollmentNo || '—'}
          </span>
        ),
      },
      {
        key: 'fullName',
        header: 'Student & Contact',
        render: (row) => (
          <div>
            <p className="font-semibold text-slate-900">{row.fullName}</p>
            <p className="text-[11px] text-slate-500">
              {row.email}
              {row.phone ? ` · ${row.phone}` : ''}
            </p>
          </div>
        ),
      },
      {
        key: 'academic',
        header: 'Institute / Dept / Sem',
        render: (row) => (
          <div className="text-[11px]">
            <p className="font-medium text-slate-800">
              {row.institute?.code ? `${row.institute.code} · ` : ''}
              {row.department?.name ?? 'Unassigned Dept'}
            </p>
            {(row.semester || row.batchYear) && (
              <p className="text-slate-500">
                {row.semester ? `Sem ${row.semester}` : ''}
                {row.semester && row.batchYear ? ' · ' : ''}
                {row.batchYear ? `Batch ${row.batchYear}` : ''}
              </p>
            )}
          </div>
        ),
      },
      {
        key: 'mentor',
        header: 'Assigned Mentor',
        render: (row) => {
          const isInactiveMentor =
            row.mentorStatus === 'INACTIVE_MENTOR' ||
            (Boolean(row.counselorId) &&
              (!row.mentor || row.mentor.isActive === false));

          if (!row.counselorId && !row.mentor) {
            return (
              <Badge tone="amber" size="xs" rounded="md">
                Unassigned Mentor
              </Badge>
            );
          }

          if (isInactiveMentor) {
            return (
              <div className="space-y-0.5 text-[11px]">
                {row.mentor ? (
                  <p className="font-semibold text-slate-800">
                    {row.mentor.fullName}
                  </p>
                ) : (
                  <p className="font-semibold text-slate-700">
                    Mentor #{row.counselorId}
                  </p>
                )}
                <Badge tone="rose" size="xs" rounded="md">
                  Inactive Mentor
                </Badge>
              </div>
            );
          }

          return (
            <div className="text-[11px]">
              <div className="flex items-center gap-1.5">
                <p className="font-semibold text-slate-800">
                  {row.mentor?.fullName}
                </p>
                <span className="rounded bg-emerald-50 px-1 py-0.2 text-[9.5px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                  Active
                </span>
              </div>
              <p className="text-slate-500">{row.mentor?.email}</p>
            </div>
          );
        },
      },
      {
        key: 'status',
        header: 'Status',
        align: 'center',
        render: (row) => (
          <Badge tone={row.isActive ? 'emerald' : 'rose'} size="xs" rounded="md">
            {row.isActive ? 'Active' : 'Inactive'}
          </Badge>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (row) => (
          <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <button
              type="button"
              onClick={() => openEditModal(row)}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3 w-3" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                setResetTarget(row);
                setResetPasswordValue('');
                setShowResetPw(false);
                setResetPwError(null);
              }}
              className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50/70 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
            >
              <KeyRound className="h-3 w-3" />
              Reset Password
            </button>
            <button
              type="button"
              disabled={togglingId === row.id}
              onClick={() => setConfirmToggleTarget(row)}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold disabled:opacity-50 ${
                row.isActive
                  ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              {row.isActive ? (
                <>
                  <ToggleRight className="h-3.5 w-3.5" />
                  Deactivate
                </>
              ) : (
                <>
                  <ToggleLeft className="h-3.5 w-3.5" />
                  Activate
                </>
              )}
            </button>
          </div>
        ),
      },
    ],
    [openEditModal, togglingId],
  );

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setError(null);
    setNotice(null);
    try {
      await adminApi.exportStudentsCsv({
        search: debouncedSearch.trim() || undefined,
        instituteId: instituteFilter ? Number(instituteFilter) : undefined,
        departmentId: deptFilter ? Number(deptFilter) : undefined,
        isActive: statusFilter === '' ? undefined : statusFilter === 'true',
        mentorStatus: mentorFilter || undefined,
      });
      setNotice('Students CSV exported cleanly.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to export students CSV',
      );
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Toolbar & Filters */}
      <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 shadow-2xs 2xl:flex-row 2xl:items-center 2xl:justify-between">
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 2xl:flex-1">
          <div className="relative min-w-[220px] flex-1 basis-full sm:basis-[220px]">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, enrollment, email"
              className="h-8 w-full rounded-md border border-slate-300 bg-white py-1 pr-2.5 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by institute"
            value={instituteFilter}
            onChange={(e) => {
              setInstituteFilter(e.target.value);
              setPage(1);
            }}
            className="h-8 min-w-[140px] flex-1 truncate rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none sm:w-[155px] sm:flex-none"
          >
            <option value="">All Institutes</option>
            {instituteOptions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by department"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="h-8 min-w-[150px] flex-1 truncate rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none sm:w-[165px] sm:flex-none"
          >
            <option value="">All Departments</option>
            {departmentOptions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as '' | 'true' | 'false');
              setPage(1);
            }}
            className="h-8 min-w-[128px] flex-1 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none sm:w-[134px] sm:flex-none"
          >
            <option value="">All Status</option>
            <option value="true">Active Only</option>
            <option value="false">Deactivated Only</option>
          </select>

          <select
            aria-label="Filter by mentor assignment"
            value={mentorFilter}
            onChange={(e) => {
              setMentorFilter(
                e.target.value as '' | 'UNASSIGNED' | 'ASSIGNED' | 'INACTIVE',
              );
              setPage(1);
            }}
            className="h-8 min-w-[140px] flex-1 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none sm:w-[150px] sm:flex-none"
          >
            <option value="">All Mentors</option>
            <option value="UNASSIGNED">Unassigned Mentor</option>
            <option value="ASSIGNED">Assigned Mentor</option>
            <option value="INACTIVE">Inactive Mentor</option>
          </select>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            disabled={exportingCsv}
            onClick={() => void handleExportCsv()}
            title="Export filtered students to CSV"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {exportingCsv ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" />
            ) : (
              <Download className="h-3.5 w-3.5 text-slate-600" />
            )}
            <span>{exportingCsv ? 'Exporting...' : 'Export CSV'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCsvFile(null);
              setImportError(null);
              setImportResult(null);
              setImportOpen(true);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            Bulk Import CSV
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-2.5 text-xs font-semibold whitespace-nowrap text-white shadow-2xs hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Student
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}
      <CredentialsReadyBanner
        credentials={credentialsBanner}
        filenamePrefix="student_credentials"
        onDismiss={() => setCredentialsBanner([])}
      />
      {error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-slate-200 bg-white py-10 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          Loading student directory...
        </div>
      ) : (
        <DataGrid
          compact
          columns={columns}
          data={students}
          rowKey={(row) => row.id}
          emptyTitle="No student accounts found"
          emptyDescription="Add a single student or upload a CSV file using Bulk Import CSV."
        />
      )}

      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            Showing page {meta.page} of {meta.totalPages} ({meta.total} total)
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-200 bg-white px-2.5 py-1 font-medium disabled:opacity-45"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              className="rounded border border-slate-200 bg-white px-2.5 py-1 font-medium disabled:opacity-45"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Create / Edit Student Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={
          form.mode === 'create'
            ? 'Add Student Account'
            : `Edit Student — ${form.enrollmentNo || form.fullName}`
        }
        subtitle="Students have read-only portal access; only Admin can edit student details or mentor assignments."
        maxWidthClass="max-w-xl"
        footer={
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="admin-student-form"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              {saving
                ? 'Saving...'
                : form.mode === 'create'
                  ? 'Create Student'
                  : 'Save Changes'}
            </button>
          </>
        }
      >
        <form
          id="admin-student-form"
          onSubmit={handleSubmitForm}
          className="space-y-3"
        >
          {formError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) =>
                  setForm((p) => ({ ...p, fullName: e.target.value }))
                }
                placeholder="e.g. Aarav Patel"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Enrollment No. *
              </label>
              <input
                type="text"
                required
                value={form.enrollmentNo}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    enrollmentNo: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="e.g. 24SSIU001"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Official Email *
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) =>
                  setForm((p) => ({ ...p, email: e.target.value }))
                }
                placeholder="student@swarrnim.edu.in"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Phone Number
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) =>
                  setForm((p) => ({ ...p, phone: e.target.value }))
                }
                placeholder="9876543210"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Institute
              </label>
              <select
                value={form.instituteId}
                onChange={(e) =>
                  setForm((p) => ({ ...p, instituteId: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                <option value="">Select Institute</option>
                {instituteOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Department
              </label>
              <select
                value={form.departmentId}
                onChange={(e) => {
                  const deptId = e.target.value;
                  const dept = departmentOptions.find(
                    (d) => String(d.id) === deptId,
                  );
                  setForm((p) => ({
                    ...p,
                    departmentId: deptId,
                    instituteId:
                      p.instituteId ||
                      (dept?.parentId ? String(dept.parentId) : ''),
                  }));
                }}
                className={INPUT_CLASS}
              >
                <option value="">Select Department</option>
                {departmentOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Semester (1–12)
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={form.semester}
                onChange={(e) =>
                  setForm((p) => ({ ...p, semester: e.target.value }))
                }
                placeholder="e.g. 3"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Batch Year
              </label>
              <input
                type="text"
                value={form.batchYear}
                onChange={(e) =>
                  setForm((p) => ({ ...p, batchYear: e.target.value }))
                }
                placeholder="e.g. 2024-28"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Assigned Faculty Mentor
              </label>
              <select
                value={form.counselorId}
                onChange={(e) =>
                  setForm((p) => ({ ...p, counselorId: e.target.value }))
                }
                className={INPUT_CLASS}
              >
                <option value="">Not Assigned</option>
                {mentors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.roleCode ?? 'STAFF'}
                    {m.departmentName ? ` · ${m.departmentName}` : ''}
                    {` · Mentees: ${m.menteeCount ?? 0}`})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Program (Optional)
              </label>
              <input
                type="text"
                value={form.program}
                onChange={(e) =>
                  setForm((p) => ({ ...p, program: e.target.value }))
                }
                placeholder="e.g. B.Tech CSE"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                {form.mode === 'create'
                  ? 'Initial Password (leave blank to auto-generate)'
                  : 'Reset Password (Optional)'}
              </label>
              <input
                type="text"
                minLength={form.mode === 'create' ? 6 : undefined}
                value={form.password}
                onChange={(e) =>
                  setForm((p) => ({ ...p, password: e.target.value }))
                }
                placeholder={
                  form.mode === 'create'
                    ? 'Leave blank to auto-generate strong password'
                    : 'Leave blank to keep existing'
                }
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>

            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, isActive: e.target.checked }))
                  }
                  className="rounded border-slate-300"
                />
                <span>Account Active (Can Sign In)</span>
              </label>
            </div>
          </div>
        </form>
      </Modal>

      {/* Bulk CSV Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => !importing && setImportOpen(false)}
        title="Bulk Import Students (CSV / Excel Export)"
        subtitle="Upload a CSV file matching the official template columns."
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              disabled={importing}
              onClick={() => setImportOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="button"
              disabled={importing || !csvFile}
              onClick={() => void handleRunImport()}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {importing ? 'Importing...' : 'Upload & Import'}
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
            <div>
              <p className="font-semibold text-slate-800">
                Expected Columns (CSV Header):
              </p>
              <p className="mt-0.5 font-mono text-[10.5px] text-slate-600">
                enrollment_no, full_name, email, phone, institute_code, department_code, semester, batch_year, mentor_email, password
              </p>
            </div>
            <button
              type="button"
              onClick={() => void adminApi.downloadStudentTemplate()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download Sample CSV
            </button>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
              Select CSV File (.csv)
            </label>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                setCsvFile(e.target.files?.[0] ?? null);
                setImportError(null);
              }}
              className="block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 file:mr-3 file:rounded file:border-0 file:bg-blue-50 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>

          {importError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-700">
              {importError}
            </div>
          )}

          {importResult && (
            <div className="space-y-2.5 rounded-md border border-slate-200 bg-white p-3">
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="font-bold text-slate-900">
                  Import Summary ({importResult.totalRows} rows):
                </span>
                <Badge tone="emerald" size="xs" rounded="md">
                  Created: {importResult.createdCount}
                </Badge>
                <Badge tone="amber" size="xs" rounded="md">
                  Skipped: {importResult.skippedCount}
                </Badge>
                <Badge tone="rose" size="xs" rounded="md">
                  Errors: {importResult.errorCount}
                </Badge>
              </div>

              {importResult.createdCredentials &&
                importResult.createdCredentials.length > 0 && (
                  <CredentialsReadyBanner
                    credentials={importResult.createdCredentials}
                    filenamePrefix="student_bulk_credentials"
                  />
                )}

              {(importResult.skipped.length > 0 ||
                importResult.errors.length > 0) && (
                <div className="max-h-48 overflow-y-auto rounded border border-slate-200">
                  <table className="min-w-full border-collapse text-left text-[11px]">
                    <thead className="border-b border-slate-200 bg-slate-50 font-bold text-slate-600">
                      <tr>
                        <th className="px-2.5 py-1.5">Row</th>
                        <th className="px-2.5 py-1.5">Status</th>
                        <th className="px-2.5 py-1.5">Enrollment / Email</th>
                        <th className="px-2.5 py-1.5">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importResult.skipped.map((s) => (
                        <tr key={`skip-${s.rowNumber}-${s.email}`}>
                          <td className="px-2.5 py-1 tabular-nums">
                            {s.rowNumber}
                          </td>
                          <td className="px-2.5 py-1 font-semibold text-amber-700">
                            Skipped
                          </td>
                          <td className="px-2.5 py-1 font-mono">
                            {s.enrollmentNo || s.email || '—'}
                          </td>
                          <td className="px-2.5 py-1 text-slate-600">
                            {s.reason}
                          </td>
                        </tr>
                      ))}
                      {importResult.errors.map((errRow) => (
                        <tr key={`err-${errRow.rowNumber}-${errRow.email}`}>
                          <td className="px-2.5 py-1 tabular-nums">
                            {errRow.rowNumber}
                          </td>
                          <td className="px-2.5 py-1 font-semibold text-rose-700">
                            Error
                          </td>
                          <td className="px-2.5 py-1 font-mono">
                            {errRow.enrollmentNo || errRow.email || '—'}
                          </td>
                          <td className="px-2.5 py-1 text-rose-700">
                            {errRow.reason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Reset Student Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => !resettingPw && setResetTarget(null)}
        title={`Reset Password — ${resetTarget?.enrollmentNo ?? resetTarget?.fullName ?? ''}`}
        subtitle="Administrative password resets are recorded in the system audit log."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={resettingPw}
              onClick={() => setResetTarget(null)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="reset-student-password-form"
              disabled={resettingPw}
              className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {resettingPw ? 'Resetting...' : 'Confirm Password Reset'}
            </button>
          </>
        }
      >
        <form
          id="reset-student-password-form"
          onSubmit={(e) => void handleResetPassword(e)}
          className="space-y-3 text-xs"
        >
          {resetPwError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-700">
              {resetPwError}
            </div>
          )}

          <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">
            <p className="font-semibold text-slate-900">
              {resetTarget?.fullName}
            </p>
            <p className="text-[11px] text-slate-500">
              {resetTarget?.enrollmentNo ? `${resetTarget.enrollmentNo} · ` : ''}
              {resetTarget?.email}
            </p>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-slate-700">
                New Password (leave blank to auto-generate)
              </label>
              <button
                type="button"
                onClick={handleGenerateResetStudentPw}
                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-blue-700 hover:bg-blue-100"
              >
                <Sparkles className="h-3 w-3" />
                Auto-Generate
              </button>
            </div>
            <div className="relative">
              <input
                type={showResetPw ? 'text' : 'password'}
                minLength={6}
                value={resetPasswordValue}
                onChange={(e) => setResetPasswordValue(e.target.value)}
                placeholder="Enter password or leave blank to auto-generate"
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-9 pl-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowResetPw((v) => !v)}
                aria-label={showResetPw ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showResetPw ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Confirm Student Activate / Deactivate Modal */}
      <Modal
        open={Boolean(confirmToggleTarget)}
        onClose={() =>
          togglingId === null && setConfirmToggleTarget(null)
        }
        title={
          confirmToggleTarget?.isActive
            ? 'Deactivate Student Account'
            : 'Activate Student Account'
        }
        subtitle="Account status changes are recorded in the audit log."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={togglingId !== null}
              onClick={() => setConfirmToggleTarget(null)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={togglingId !== null || !confirmToggleTarget}
              onClick={() =>
                confirmToggleTarget && void handleToggleActive(confirmToggleTarget)
              }
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 ${
                confirmToggleTarget?.isActive
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {togglingId !== null
                ? 'Updating...'
                : confirmToggleTarget?.isActive
                  ? 'Confirm Deactivate'
                  : 'Confirm Activate'}
            </button>
          </>
        }
      >
        <div className="space-y-2 text-xs text-slate-700">
          <p>
            Are you sure you want to{' '}
            <strong>
              {confirmToggleTarget?.isActive ? 'deactivate' : 'activate'}
            </strong>{' '}
            the student account for{' '}
            <strong>{confirmToggleTarget?.fullName}</strong> (
            <span className="font-mono">
              {confirmToggleTarget?.enrollmentNo ?? confirmToggleTarget?.email}
            </span>
            )?
          </p>
          {confirmToggleTarget?.isActive && (
            <p className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
              Deactivated students are immediately blocked from signing into the Student Portal.
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}
