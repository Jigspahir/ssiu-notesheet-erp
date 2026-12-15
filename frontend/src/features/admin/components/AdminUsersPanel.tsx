import {
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useDebouncedValue } from '../../../utils/use-debounced-value';
import type { BadgeTone } from '../../../constants/notesheet.constants';
import {
  Badge,
  DataGrid,
  Modal,
  TooltipButton,
  type DataGridColumn,
} from '../../../shared/components';
import type {
  AccessScope,
  CredentialCsvRow,
  UserModulePermissions,
} from '../../../types/notesheet.types';
import { formatDateTime } from '../../../utils/formatters';
import {
  ACCESS_SCOPE_LABELS,
  clonePermissions,
  countEnabledPermissions,
  generateStrongTempPassword,
  getDefaultAccessScopeForRole,
  getDefaultPermissionsForRole,
} from '../../../utils/permissions';
import {
  getProfileCategoryLabel,
  PROFILE_CHANGE_STATUS_META,
} from '../../auth/profile.api';
import {
  adminApi,
  type AdminDepartmentRecord,
  type AdminOverviewResult,
  type AdminProfileChangeRequest,
  type AdminProfileChangeRequestStatus,
  type AdminRoleOption,
  type AdminUser,
  type BulkUserImportSummary,
} from '../api/admin.api';
import { CredentialsReadyBanner } from './CredentialsReadyBanner';

interface AdminUsersPanelProps {
  onMutated?: () => void;
  managedByOverview?: boolean;
  initialOverview?: AdminOverviewResult | null;
  initialLoading?: boolean;
}

const INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none';

const ACCESS_SCOPE_TONES: Record<AccessScope, BadgeTone> = {
  ALL_UNIVERSITY: 'indigo',
  ALL_ACADEMIC: 'purple',
  INSTITUTE: 'blue',
  DEPARTMENT: 'emerald',
  OFFICE_BRANCH: 'amber',
};

const ACCESS_SCOPES: AccessScope[] = [
  'ALL_UNIVERSITY',
  'ALL_ACADEMIC',
  'INSTITUTE',
  'DEPARTMENT',
  'OFFICE_BRANCH',
];

type PasswordMode = 'manual' | 'auto';

interface PasswordFieldProps {
  label: string;
  required?: boolean;
  mode: PasswordMode;
  onModeChange: (mode: PasswordMode) => void;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggleVisible: () => void;
}

function PasswordGeneratorField({
  label,
  required = false,
  mode,
  onModeChange,
  value,
  onChange,
  visible,
  onToggleVisible,
}: PasswordFieldProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback omitted in restricted contexts
    }
  };

  return (
    <div className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50/70 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[11px] font-semibold text-slate-700">
          {label} {required && '*'}
        </label>
        <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[10.5px]">
          <button
            type="button"
            onClick={() => {
              onModeChange('manual');
            }}
            className={`rounded px-2 py-0.5 font-semibold transition ${
              mode === 'manual'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Manual Entry
          </button>
          <button
            type="button"
            onClick={() => {
              onModeChange('auto');
              onChange(generateStrongTempPassword(12));
              if (!visible) onToggleVisible();
            }}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold transition ${
              mode === 'auto'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            Auto-Generate
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <input
            type={visible ? 'text' : 'password'}
            required={required}
            minLength={8}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Minimum 8 characters"
            className={`${INPUT_CLASS} pr-8 font-mono`}
          />
          <button
            type="button"
            onClick={onToggleVisible}
            title={visible ? 'Hide password' : 'Show password'}
            className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
          >
            {visible ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {mode === 'auto' && (
          <button
            type="button"
            onClick={() => onChange(generateStrongTempPassword(12))}
            title="Regenerate strong password"
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        )}

        <button
          type="button"
          disabled={!value}
          onClick={() => void handleCopy()}
          title="Copy password"
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-600" />
              <span className="text-emerald-700">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

interface UserModalState {
  mode: 'create' | 'edit';
  userId?: number;
  fullName: string;
  email: string;
  password: string;
  passwordMode: PasswordMode;
  roleId: string;
  instituteId: string;
  departmentId: string;
  officeId: string;
  accessScope: AccessScope;
  permissions: UserModulePermissions;
  employeeCode: string;
  enrollmentNo: string;
  designation: string;
  program: string;
  mobileNumber: string;
  photoUrl: string;
  gender: string;
  bloodGroup: string;
  phone: string;
  isActive: boolean;
  canViewPriorHistory: boolean;
  canRouteDirectRegistrar: boolean;
  currentEffectiveFrom: string | null;
  resetEffectiveFrom: boolean;
  assignmentReason: string;
  initialAssignment?: {
    roleId: string;
    instituteId: string;
    departmentId: string;
    officeId: string;
    accessScope: AccessScope;
  };
}

function isVisibleTenantUser(u: AdminUser): boolean {
  if (u.role?.code === 'SUPER_ADMIN') return false;
  if ((u.employeeCode ?? '').toUpperCase().startsWith('JMG-SADM-')) return false;
  if (u.fullName.trim().toLowerCase() === 'jay murlidhar group super admin') {
    return false;
  }
  return true;
}

export function AdminUsersPanel({
  onMutated,
  managedByOverview = false,
  initialOverview = null,
  initialLoading = false,
}: AdminUsersPanelProps) {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<AdminRoleOption[]>([]);
  const [departments, setDepartments] = useState<AdminDepartmentRecord[]>([]);
  const [meta, setMeta] = useState({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  });

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [roleFilter, setRoleFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'true' | 'false'>('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [savingUserId, setSavingUserId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create / Edit User modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showCreatePw, setShowCreatePw] = useState(false);
  const [userForm, setUserForm] = useState<UserModalState>({
    mode: 'create',
    fullName: '',
    email: '',
    password: '',
    passwordMode: 'manual',
    roleId: '',
    instituteId: '',
    departmentId: '',
    officeId: '',
    accessScope: 'DEPARTMENT',
    permissions: getDefaultPermissionsForRole('FACULTY'),
    employeeCode: '',
    enrollmentNo: '',
    designation: '',
    program: '',
    mobileNumber: '',
    photoUrl: '',
    gender: '',
    bloodGroup: '',
    phone: '',
    isActive: true,
    canViewPriorHistory: false,
    canRouteDirectRegistrar: false,
    currentEffectiveFrom: null,
    resetEffectiveFrom: true,
    assignmentReason: '',
  });

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [resetPasswordMode, setResetPasswordMode] =
    useState<PasswordMode>('manual');
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [credentialsBanner, setCredentialsBanner] = useState<CredentialCsvRow[]>(
    [],
  );

  // Bulk user import/create modal state
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkCsvFile, setBulkCsvFile] = useState<File | null>(null);
  const [bulkQuickText, setBulkQuickText] = useState('');
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResult, setBulkResult] = useState<BulkUserImportSummary | null>(
    null,
  );
  const hydratedOverviewRef = useRef(false);
  const formErrorRef = useRef<HTMLDivElement | null>(null);

  // Profile change requests state
  const [changeRequests, setChangeRequests] = useState<
    AdminProfileChangeRequest[]
  >([]);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [updatingReqId, setUpdatingReqId] = useState<number | null>(null);
  const [reqNoteDrafts, setReqNoteDrafts] = useState<Record<number, string>>(
    {},
  );

  const applyRolesAndDepts = useCallback(
    (roleList: AdminRoleOption[], deptList: AdminDepartmentRecord[]) => {
      const scopedRoles = roleList.filter((r) => r.code !== 'SUPER_ADMIN');
      setRoles(scopedRoles);
      setDepartments(deptList);
      const facultyRole =
        scopedRoles.find((r) => r.code === 'FACULTY') ?? scopedRoles[0];
      if (facultyRole) {
        setUserForm((p) =>
          p.roleId
            ? p
            : {
                ...p,
                roleId: String(facultyRole.id),
                accessScope: getDefaultAccessScopeForRole(facultyRole.code),
                permissions: getDefaultPermissionsForRole(facultyRole.code),
              },
        );
      }
    },
    [],
  );

  useEffect(() => {
    if (managedByOverview) {
      if (initialOverview) {
        applyRolesAndDepts(initialOverview.roles, initialOverview.departments);
      }
      return;
    }
    Promise.all([adminApi.listRoles(), adminApi.listDepartments()])
      .then(([roleList, deptList]) => {
        applyRolesAndDepts(roleList, deptList);
      })
      .catch(() => {});
  }, [applyRolesAndDepts, initialOverview, managedByOverview]);

  useEffect(() => {
    if (!modalOpen) return;
    let active = true;
    Promise.all([adminApi.listRoles(), adminApi.listDepartments()])
      .then(([roleList, deptList]) => {
        if (!active) return;
        applyRolesAndDepts(roleList, deptList);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [applyRolesAndDepts, modalOpen]);

  useEffect(() => {
    if (formError) {
      formErrorRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [formError]);

  const loadChangeRequests = useCallback(async () => {
    try {
      const list = await adminApi.listProfileChangeRequests();
      setChangeRequests(list);
    } catch {
      // Non-blocking background load for change requests badge
    }
  }, []);

  useEffect(() => {
    void loadChangeRequests();
  }, [loadChangeRequests]);

  const handleUpdateChangeRequest = async (
    reqItem: AdminProfileChangeRequest,
    status: AdminProfileChangeRequestStatus,
  ) => {
    setUpdatingReqId(reqItem.id);
    setError(null);
    setNotice(null);
    try {
      const noteText = reqNoteDrafts[reqItem.id]?.trim() || null;
      const updated = await adminApi.updateProfileChangeRequest(reqItem.id, {
        status,
        resolutionNote: noteText,
        adminNotes: noteText,
      });
      setChangeRequests((prev) =>
        prev.map((r) => (r.id === updated.id ? updated : r)),
      );
      setNotice(
        `Updated ticket ${updated.ticketCode} for ${updated.user?.email ?? 'user'} to ${PROFILE_CHANGE_STATUS_META[updated.status].label}.`,
      );
      onMutated?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to update profile change request',
      );
    } finally {
      setUpdatingReqId(null);
    }
  };

  const pendingChangeRequestsCount = useMemo(
    () =>
      changeRequests.filter(
        (r) => r.status === 'OPEN' || r.status === 'IN_PROGRESS',
      ).length,
    [changeRequests],
  );

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listUsers({
        search: debouncedSearch.trim() || undefined,
        roleId: roleFilter ? Number(roleFilter) : undefined,
        departmentId: deptFilter ? Number(deptFilter) : undefined,
        isActive: statusFilter === '' ? undefined : statusFilter === 'true',
        page,
        limit: 25,
      });
      setUsers(res.data.filter(isVisibleTenantUser));
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, deptFilter, page, roleFilter, statusFilter]);

  useEffect(() => {
    const isDefaultQuery =
      !debouncedSearch.trim() &&
      !roleFilter &&
      !deptFilter &&
      statusFilter === '' &&
      page === 1;

    if (
      managedByOverview &&
      isDefaultQuery &&
      !hydratedOverviewRef.current
    ) {
      if (initialOverview) {
        setUsers(initialOverview.users.data.filter(isVisibleTenantUser));
        setMeta(initialOverview.users.meta);
        setLoading(false);
        hydratedOverviewRef.current = true;
      } else {
        setLoading(initialLoading);
      }
      return;
    }

    void loadUsers();
  }, [
    debouncedSearch,
    deptFilter,
    initialLoading,
    initialOverview,
    loadUsers,
    managedByOverview,
    page,
    roleFilter,
    statusFilter,
  ]);

  const openCreateModal = () => {
    const defaultRole =
      roles.find((r) => r.code === 'FACULTY') ?? roles[0];
    const roleCode = defaultRole?.code ?? 'FACULTY';
    setFormError(null);
    setShowCreatePw(false);
    setUserForm({
      mode: 'create',
      fullName: '',
      email: '',
      password: '',
      passwordMode: 'manual',
      roleId: defaultRole ? String(defaultRole.id) : '',
      instituteId: '',
      departmentId: '',
      officeId: '',
      accessScope: getDefaultAccessScopeForRole(roleCode),
      permissions: getDefaultPermissionsForRole(roleCode),
      employeeCode: '',
      enrollmentNo: '',
      designation: '',
      program: '',
      mobileNumber: '',
      photoUrl: '',
      gender: '',
      bloodGroup: '',
      phone: '',
      isActive: true,
      canViewPriorHistory: false,
      canRouteDirectRegistrar: false,
      currentEffectiveFrom: null,
      resetEffectiveFrom: true,
      assignmentReason: '',
    });
    setModalOpen(true);
  };

  const openEditModal = useCallback((target: AdminUser) => {
    const roleCode = target.role?.code ?? 'FACULTY';
    const initRoleId = String(target.roleId);
    const initInstId = target.instituteId ? String(target.instituteId) : '';
    const initDeptId = target.departmentId ? String(target.departmentId) : '';
    const initOfficeId = target.officeId ? String(target.officeId) : '';
    const initScope =
      target.accessScope ?? getDefaultAccessScopeForRole(roleCode);
    setFormError(null);
    setUserForm({
      mode: 'edit',
      userId: target.id,
      fullName: target.fullName,
      email: target.email,
      password: '',
      passwordMode: 'manual',
      roleId: initRoleId,
      instituteId: initInstId,
      departmentId: initDeptId,
      officeId: initOfficeId,
      accessScope: initScope,
      permissions: clonePermissions(
        target.permissions ?? getDefaultPermissionsForRole(roleCode),
      ),
      employeeCode: target.employeeCode ?? '',
      enrollmentNo: target.enrollmentNo ?? '',
      designation: target.designation ?? '',
      program: target.program ?? '',
      mobileNumber: target.mobileNumber ?? target.phone ?? '',
      photoUrl: target.photoUrl ?? '',
      gender: target.gender ?? '',
      bloodGroup: target.bloodGroup ?? '',
      phone: target.phone ?? '',
      isActive: target.isActive,
      canViewPriorHistory: Boolean(target.canViewPriorHistory),
      canRouteDirectRegistrar: Boolean(target.canRouteDirectRegistrar),
      currentEffectiveFrom: target.assignmentEffectiveFrom ?? target.createdAt,
      resetEffectiveFrom: false,
      assignmentReason: '',
      initialAssignment: {
        roleId: initRoleId,
        instituteId: initInstId,
        departmentId: initDeptId,
        officeId: initOfficeId,
        accessScope: initScope,
      },
    });
    setModalOpen(true);
  }, []);

  const handleQuickPatch = useCallback(
    async (
      target: AdminUser,
      patch: { roleId?: number; isActive?: boolean },
      successText: string,
    ) => {
      setSavingUserId(target.id);
      setError(null);
      setNotice(null);
      try {
        const updated = await adminApi.updateUser(target.id, patch);
        setUsers((prev) =>
          prev.map((u) => (u.id === updated.id ? updated : u)),
        );
        setNotice(successText);
        onMutated?.();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to update user',
        );
      } finally {
        setSavingUserId(null);
      }
    },
    [onMutated],
  );

  const handleRoleChangeInModal = (nextRoleId: string) => {
    const selectedRole = roles.find((r) => String(r.id) === nextRoleId);
    if (!selectedRole) {
      setUserForm((p) => ({ ...p, roleId: nextRoleId }));
      return;
    }
    const nextScope = getDefaultAccessScopeForRole(selectedRole.code);
    setFormError(null);
    setUserForm((p) => {
      let derivedInstituteId = p.instituteId;
      if (
        (nextScope === 'INSTITUTE' || nextScope === 'DEPARTMENT') &&
        !derivedInstituteId &&
        p.departmentId
      ) {
        const selectedDept = departments.find(
          (d) => String(d.id) === p.departmentId,
        );
        if (selectedDept?.parentId) {
          const parentInst = instituteOptions.find(
            (inst) => inst.id === selectedDept.parentId,
          );
          if (parentInst) {
            derivedInstituteId = String(parentInst.id);
          }
        }
      }
      return {
        ...p,
        roleId: nextRoleId,
        accessScope: nextScope,
        instituteId: derivedInstituteId,
        permissions: getDefaultPermissionsForRole(selectedRole.code),
      };
    });
  };

  const handleSubmitUserModal = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!userForm.fullName.trim() || !userForm.email.trim()) {
      setFormError('Full name and official email are required.');
      return;
    }
    if (!userForm.roleId) {
      setFormError('Please select a role.');
      return;
    }

    const selectedRole = roles.find((r) => String(r.id) === userForm.roleId);
    if (
      userForm.mode === 'create' &&
      userForm.password.trim() &&
      userForm.password.trim().length < 8
    ) {
      setFormError(
        'Temporary password must be at least 8 characters when provided.',
      );
      return;
    }
    if (
      selectedRole?.code !== 'ADMIN' &&
      userForm.accessScope === 'INSTITUTE' &&
      !userForm.instituteId
    ) {
      setFormError(
        'Access Scope Specific Institute requires selecting an institute.',
      );
      return;
    }
    if (
      selectedRole?.code !== 'ADMIN' &&
      userForm.accessScope === 'DEPARTMENT' &&
      !userForm.departmentId
    ) {
      setFormError(
        'Access Scope Specific Department requires selecting a department.',
      );
      return;
    }
    if (
      selectedRole?.code !== 'ADMIN' &&
      userForm.accessScope === 'OFFICE_BRANCH' &&
      !userForm.officeId
    ) {
      setFormError(
        'Access Scope Specific Office / Branch requires selecting an office or branch.',
      );
      return;
    }

    setSavingForm(true);
    try {
      const instituteId = userForm.instituteId
        ? Number(userForm.instituteId)
        : null;
      const departmentId = userForm.departmentId
        ? Number(userForm.departmentId)
        : null;
      const officeId = userForm.officeId ? Number(userForm.officeId) : null;

      if (userForm.mode === 'create') {
        const shouldAuto =
          userForm.passwordMode === 'auto' || !userForm.password.trim();
        const created = await adminApi.createUser({
          fullName: userForm.fullName.trim(),
          email: userForm.email.trim(),
          password: userForm.password.trim() || undefined,
          autoGeneratePassword: shouldAuto,
          roleId: Number(userForm.roleId),
          instituteId,
          departmentId,
          officeId,
          accessScope: userForm.accessScope,
          permissions: userForm.permissions,
          employeeCode: userForm.employeeCode.trim() || null,
          enrollmentNo: userForm.enrollmentNo.trim() || null,
          designation: userForm.designation.trim() || null,
          program: userForm.program.trim() || null,
          mobileNumber: userForm.mobileNumber.trim() || null,
          photoUrl: userForm.photoUrl.trim() || null,
          gender: userForm.gender.trim() || null,
          bloodGroup: userForm.bloodGroup.trim() || null,
          phone: userForm.mobileNumber.trim() || userForm.phone.trim() || null,
          isActive: userForm.isActive,
          canViewPriorHistory: userForm.canViewPriorHistory,
          canRouteDirectRegistrar: userForm.canRouteDirectRegistrar,
        });
        if (created.credential) {
          setCredentialsBanner([created.credential]);
        }
        setNotice(`Created user ${created.fullName} (${created.email}).`);
      } else if (userForm.userId) {
        const unitOrScopeChanged = Boolean(
          userForm.initialAssignment &&
            (userForm.instituteId !== userForm.initialAssignment.instituteId ||
              userForm.departmentId !== userForm.initialAssignment.departmentId ||
              userForm.officeId !== userForm.initialAssignment.officeId ||
              userForm.accessScope !== userForm.initialAssignment.accessScope),
        );
        const updated = await adminApi.updateUser(userForm.userId, {
          fullName: userForm.fullName.trim(),
          email: userForm.email.trim(),
          roleId: Number(userForm.roleId),
          instituteId,
          departmentId,
          officeId,
          accessScope: userForm.accessScope,
          permissions: userForm.permissions,
          employeeCode: userForm.employeeCode.trim() || null,
          enrollmentNo: userForm.enrollmentNo.trim() || null,
          designation: userForm.designation.trim() || null,
          program: userForm.program.trim() || null,
          mobileNumber: userForm.mobileNumber.trim() || null,
          photoUrl: userForm.photoUrl.trim() || null,
          gender: userForm.gender.trim() || null,
          bloodGroup: userForm.bloodGroup.trim() || null,
          phone: userForm.mobileNumber.trim() || userForm.phone.trim() || null,
          isActive: userForm.isActive,
          canViewPriorHistory: userForm.canViewPriorHistory,
          canRouteDirectRegistrar: userForm.canRouteDirectRegistrar,
          resetEffectiveFrom: unitOrScopeChanged
            ? userForm.resetEffectiveFrom
            : userForm.resetEffectiveFrom
              ? true
              : undefined,
          assignmentReason: userForm.assignmentReason.trim() || null,
        });
        setNotice(`Updated user ${updated.fullName} (${updated.email}).`);
      }

      setModalOpen(false);
      await loadUsers();
      onMutated?.();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save user account',
      );
    } finally {
      setSavingForm(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    if (resetPasswordValue.trim() && resetPasswordValue.trim().length < 8) {
      setResetError(
        'New password must be at least 8 characters when entered manually.',
      );
      return;
    }
    setResetting(true);
    try {
      const shouldAuto =
        resetPasswordMode === 'auto' || !resetPasswordValue.trim();
      const updated = await adminApi.updateUser(resetTarget.id, {
        password: resetPasswordValue.trim() || undefined,
        autoGeneratePassword: shouldAuto,
      });
      if (updated.credential) {
        setCredentialsBanner([updated.credential]);
      }
      setNotice(`Password reset cleanly for ${resetTarget.email}.`);
      setResetTarget(null);
      setResetPasswordValue('');
      onMutated?.();
    } catch (err) {
      setResetError(
        err instanceof Error ? err.message : 'Unable to reset password',
      );
    } finally {
      setResetting(false);
    }
  };

  const handleRunBulkUsers = async () => {
    setBulkError(null);
    setBulkResult(null);
    if (!bulkCsvFile && !bulkQuickText.trim()) {
      setBulkError(
        'Select a CSV file or paste user rows (Full Name, Email, RoleCode, DeptCode).',
      );
      return;
    }
    setBulkSubmitting(true);
    try {
      const summary = bulkCsvFile
        ? await adminApi.bulkImportUsersCsv(bulkCsvFile)
        : await adminApi.bulkCreateUsersRows(
            bulkQuickText
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter(Boolean)
              .map((line) => {
                const [
                  fullName,
                  email,
                  roleCode,
                  departmentCode,
                  employeeCode,
                ] = line.split(',').map((c) => c.trim());
                return {
                  fullName: fullName || '',
                  email: email || '',
                  roleCode: roleCode || 'FACULTY',
                  departmentCode: departmentCode || undefined,
                  employeeCode: employeeCode || undefined,
                };
              }),
          );
      setBulkResult(summary);
      if (summary.createdCredentials.length > 0) {
        setCredentialsBanner(summary.createdCredentials);
        setNotice(
          `Created ${summary.createdCount} user(s) with generated temporary passwords.`,
        );
        await loadUsers();
        onMutated?.();
      }
    } catch (err) {
      setBulkError(
        err instanceof Error ? err.message : 'Bulk user creation failed',
      );
    } finally {
      setBulkSubmitting(false);
    }
  };

  const instituteOptions = useMemo(
    () =>
      departments.filter(
        (d) =>
          d.type === 'INSTITUTE' &&
          (d.isActive || String(d.id) === userForm.instituteId),
      ),
    [departments, userForm.instituteId],
  );

  const departmentOptions = useMemo(
    () =>
      departments.filter(
        (d) =>
          d.type === 'DEPARTMENT' &&
          (d.isActive || String(d.id) === userForm.departmentId),
      ),
    [departments, userForm.departmentId],
  );

  const officeBranchOptions = useMemo(
    () =>
      departments.filter(
        (d) =>
          (d.type === 'OFFICE' || d.type === 'BRANCH') &&
          (d.isActive || String(d.id) === userForm.officeId),
      ),
    [departments, userForm.officeId],
  );

  const columns = useMemo<Array<DataGridColumn<AdminUser>>>(
    () => [
      {
        key: 'id',
        header: '#',
        align: 'center',
        className: 'w-10 text-slate-500 tabular-nums',
        render: (row) => row.id,
      },
      {
        key: 'user',
        header: 'User & Designation',
        render: (row) => {
          const totalMentees = row.menteeCount ?? 0;
          const activeMentees = row.activeMenteeCount ?? 0;
          const roleCode = row.role?.code;
          const showMenteeBadge =
            totalMentees > 0 ||
            roleCode === 'FACULTY' ||
            roleCode === 'HOD' ||
            roleCode === 'HOI' ||
            roleCode === 'ACADEMIC_HEAD';

          return (
            <div className="min-w-[175px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-slate-900">
                  {row.fullName}
                </span>
                {row.id === currentUser?.userId && (
                  <Badge tone="indigo" size="xs" rounded="md">
                    You
                  </Badge>
                )}
                {showMenteeBadge && (
                  <span
                    title={`Assigned Mentees: ${totalMentees} total (${activeMentees} active, ${Math.max(0, totalMentees - activeMentees)} deactivated)`}
                    className={`inline-flex items-center rounded border px-1.5 py-0.2 text-[10px] font-semibold tabular-nums ${
                      totalMentees > 0
                        ? 'border-sky-200 bg-sky-50 text-sky-700'
                        : 'border-slate-200 bg-slate-50 text-slate-500'
                    }`}
                  >
                    Mentees: {totalMentees}
                    {totalMentees > 0 && activeMentees !== totalMentees
                      ? ` (${activeMentees} act)`
                      : ''}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600">{row.email}</p>
              {(row.employeeCode || row.designation) && (
                <p className="text-[10.5px] text-slate-400">
                  {[
                    row.employeeCode,
                    row.designation?.replace(/\bUnivesity\b/g, 'University'),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
          );
        },
      },
      {
        key: 'role',
        header: 'Role',
        render: (row) => (
          <select
            aria-label={`Role for ${row.fullName}`}
            disabled={savingUserId === row.id || row.id === currentUser?.userId}
            value={row.roleId}
            onChange={(e) => {
              const nextRoleId = Number(e.target.value);
              const nextRole = roles.find((r) => r.id === nextRoleId);
              void handleQuickPatch(
                row,
                { roleId: nextRoleId },
                `Updated role for ${row.email} to ${nextRole?.code ?? nextRoleId}.`,
              );
            }}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 disabled:bg-slate-100 focus:border-blue-500 focus:outline-none"
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} — {r.name}
              </option>
            ))}
          </select>
        ),
      },
      {
        key: 'orgUnits',
        header: 'Department & Office',
        render: (row) => (
          <div className="min-w-[165px] space-y-0.5 text-[11px]">
            {row.institute && (
              <div className="text-slate-600">
                <span className="font-semibold text-slate-500">Inst:</span>{' '}
                {row.institute.code} — {row.institute.name}
              </div>
            )}
            <div className="text-slate-800">
              <span className="font-semibold text-slate-500">Dept:</span>{' '}
              {row.department
                ? `${row.department.code} — ${row.department.name}`
                : '—'}
            </div>
            <div className="text-slate-800">
              <span className="font-semibold text-slate-500">Office:</span>{' '}
              {row.office ? `${row.office.code} — ${row.office.name}` : '—'}
            </div>
          </div>
        ),
      },
      {
        key: 'scope',
        header: 'Scope & Perms',
        render: (row) => {
          const scope =
            row.accessScope ??
            getDefaultAccessScopeForRole(row.role?.code ?? 'FACULTY');
          const permCount = row.permissions
            ? countEnabledPermissions(row.permissions)
            : 0;
          return (
            <div className="space-y-0.5">
              <Badge
                tone={ACCESS_SCOPE_TONES[scope] ?? 'slate'}
                size="xs"
                rounded="md"
              >
                {ACCESS_SCOPE_LABELS[scope]?.shortLabel ?? scope}
              </Badge>
              <p className="text-[10px] text-slate-500">
                {permCount}/9 permissions
              </p>
              {row.assignmentEffectiveFrom && (
                <p
                  className="text-[10px] text-slate-400"
                  title={`Data visibility effective from ${formatDateTime(row.assignmentEffectiveFrom)}`}
                >
                  Eff: {formatDateTime(row.assignmentEffectiveFrom)}
                </p>
              )}
              {row.canViewPriorHistory && (
                <p className="text-[10px] font-semibold text-blue-600">
                  Prior History: Read-Only
                </p>
              )}
              {row.canRouteDirectRegistrar && (
                <p className="text-[10px] font-semibold text-amber-700">
                  Direct to R.O: Allowed
                </p>
              )}
            </div>
          );
        },
      },
      {
        key: 'status',
        header: 'Status',
        align: 'center',
        render: (row) => {
          const isSelf = row.id === currentUser?.userId;
          return (
            <button
              type="button"
              disabled={savingUserId === row.id || isSelf}
              title={
                isSelf
                  ? 'Active session administrator'
                  : row.isActive
                    ? 'Click to deactivate user'
                    : 'Click to activate user'
              }
              onClick={() =>
                void handleQuickPatch(
                  row,
                  { isActive: !row.isActive },
                  `${row.isActive ? 'Deactivated' : 'Activated'} user ${row.email}.`,
                )
              }
              className="disabled:cursor-not-allowed disabled:opacity-65"
            >
              <Badge
                tone={row.isActive ? 'emerald' : 'rose'}
                size="xs"
                rounded="md"
              >
                {row.isActive ? (
                  <>
                    <UserCheck className="mr-1 inline h-3 w-3" />
                    Active
                  </>
                ) : (
                  <>
                    <UserX className="mr-1 inline h-3 w-3" />
                    Inactive
                  </>
                )}
              </Badge>
            </button>
          );
        },
      },
      {
        key: 'lastLogin',
        header: 'Last Login',
        className: 'text-[11px] text-slate-500 tabular-nums',
        render: (row) =>
          row.lastLoginAt ? formatDateTime(row.lastLoginAt) : 'Never',
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'center',
        sticky: 'right',
        render: (row) => (
          <div className="flex items-center justify-center gap-1">
            <TooltipButton
              tooltip="Edit User & Access"
              onClick={() => openEditModal(row)}
            >
              <Pencil className="h-3.5 w-3.5 text-blue-600" />
            </TooltipButton>
            <TooltipButton
              tooltip="Reset Password"
              onClick={() => {
                setResetTarget(row);
                setResetPasswordValue('');
                setResetPasswordMode('manual');
                setResetError(null);
                setShowResetPw(false);
              }}
            >
              <KeyRound className="h-3.5 w-3.5 text-amber-600" />
            </TooltipButton>
          </div>
        ),
      },
    ],
    [
      currentUser?.userId,
      handleQuickPatch,
      openEditModal,
      roles,
      savingUserId,
    ],
  );

  const selectedModalRole = roles.find((r) => String(r.id) === userForm.roleId);

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setError(null);
    setNotice(null);
    try {
      await adminApi.exportUsersCsv({
        search: debouncedSearch.trim() || undefined,
        roleId: roleFilter ? Number(roleFilter) : undefined,
        departmentId: deptFilter ? Number(deptFilter) : undefined,
        isActive: statusFilter === '' ? undefined : statusFilter === 'true',
      });
      setNotice('ERP users CSV exported cleanly.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to export users CSV',
      );
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 shadow-2xs">
        <div className="grid w-full min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:w-auto lg:flex-wrap lg:items-center">
          <div className="relative w-full lg:min-w-[235px] lg:flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, email, employee code"
              className="h-8 w-full rounded-md border border-slate-300 bg-white py-1 pr-2.5 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none lg:w-[115px] lg:shrink-0"
          >
            <option value="">All Roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by organization unit"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="h-8 w-full truncate rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none lg:w-[170px] lg:shrink-0"
          >
            <option value="">All Org Units</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                [{d.type}] {d.code} — {d.name}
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
            className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none lg:w-[120px] lg:shrink-0"
          >
            <option value="">All Statuses</option>
            <option value="true">Active Only</option>
            <option value="false">Inactive Only</option>
          </select>
        </div>

        <div className="ml-auto flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRequestsOpen((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap transition ${
              requestsOpen
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                : pendingChangeRequestsCount > 0
                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>
              Change Requests
              {pendingChangeRequestsCount > 0
                ? ` (${pendingChangeRequestsCount} Pending)`
                : changeRequests.length > 0
                  ? ` (${changeRequests.length})`
                  : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              void loadUsers();
              void loadChangeRequests();
            }}
            title="Refresh users"
            aria-label="Refresh users"
            className="inline-flex h-8 items-center justify-center rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={exportingCsv}
            onClick={() => void handleExportCsv()}
            title="Export filtered ERP users to CSV"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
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
              setBulkCsvFile(null);
              setBulkQuickText('');
              setBulkError(null);
              setBulkResult(null);
              setBulkOpen(true);
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold whitespace-nowrap text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            Bulk Create / CSV
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-8 items-center gap-1 rounded-md bg-blue-600 px-3 text-xs font-semibold whitespace-nowrap text-white shadow-2xs hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Create User
          </button>
        </div>
      </div>

      {requestsOpen && (
        <section className="space-y-2 rounded-lg border border-indigo-200 bg-white p-3 shadow-2xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <h3 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
                User Profile &amp; Assignment Change Requests
              </h3>
              <p className="text-[11px] text-slate-500">
                Review user-submitted requests, edit their account directly, and
                mark requests resolved.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRequestsOpen(false)}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
            >
              Hide
            </button>
          </div>

          {changeRequests.length === 0 ? (
            <p className="rounded bg-slate-50 px-3 py-2 text-xs text-slate-500">
              No profile change requests submitted yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
              {changeRequests.map((reqItem) => {
                const statusMeta = PROFILE_CHANGE_STATUS_META[reqItem.status];
                const isBusy = updatingReqId === reqItem.id;
                return (
                  <div
                    key={reqItem.id}
                    className="flex flex-col gap-2 p-2.5 text-xs lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-blue-700">
                          {reqItem.ticketCode}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {reqItem.user?.fullName}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          ({reqItem.user?.email})
                        </span>
                        <Badge tone="slate" size="xs" rounded="md">
                          {getProfileCategoryLabel(reqItem.requestCategory)}
                        </Badge>
                        <Badge
                          tone={statusMeta.tone}
                          size="xs"
                          rounded="md"
                        >
                          {statusMeta.label}
                        </Badge>
                        {reqItem.assignedToUser && (
                          <span className="text-[10.5px] text-slate-500">
                            Assigned: {reqItem.assignedToUser.fullName}
                          </span>
                        )}
                        <span className="text-[10.5px] text-slate-400">
                          {formatDateTime(reqItem.createdAt)}
                        </span>
                      </div>
                      <p className="font-medium text-slate-800">
                        {reqItem.requestedDetails ||
                          getProfileCategoryLabel(reqItem.requestCategory)}
                      </p>
                      {reqItem.reason && (
                        <p className="text-[11px] text-slate-600">
                          <span className="font-semibold text-slate-500">
                            Reason:
                          </span>{' '}
                          {reqItem.reason}
                        </p>
                      )}
                      {(reqItem.resolutionNote || reqItem.adminNotes) && (
                        <p className="text-[11px] text-blue-700">
                          <span className="font-semibold">
                            Resolution Note:
                          </span>{' '}
                          {reqItem.resolutionNote || reqItem.adminNotes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {reqItem.user && (
                        <button
                          type="button"
                          onClick={() => openEditModal(reqItem.user)}
                          className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit User
                        </button>
                      )}
                      {reqItem.status !== 'RESOLVED' &&
                        reqItem.status !== 'REJECTED' && (
                          <>
                            <input
                              type="text"
                              placeholder="Admin note (optional)"
                              value={reqNoteDrafts[reqItem.id] ?? ''}
                              onChange={(e) =>
                                setReqNoteDrafts((p) => ({
                                  ...p,
                                  [reqItem.id]: e.target.value,
                                }))
                              }
                              className="w-40 rounded border border-slate-300 px-2 py-1 text-[11px] focus:border-blue-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleUpdateChangeRequest(
                                  reqItem,
                                  'RESOLVED',
                                )
                              }
                              className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Resolve
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleUpdateChangeRequest(
                                  reqItem,
                                  'REJECTED',
                                )
                              }
                              className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              Dismiss
                            </button>
                          </>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}
      <CredentialsReadyBanner
        credentials={credentialsBanner}
        filenamePrefix="university_staff_credentials"
        onDismiss={() => setCredentialsBanner([])}
      />

      <DataGrid
        compact
        columns={columns}
        data={users}
        rowKey={(row) => row.id}
        loading={loading}
        emptyTitle="No matching user accounts"
        emptyDescription="Try clearing filters or create a new ERP user account."
        pagination={{
          page: meta.page,
          pageSize: meta.limit,
          totalPages: meta.totalPages,
          total: meta.total,
          onPageChange: setPage,
        }}
      />

      {/* Create / Edit User Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !savingForm && setModalOpen(false)}
        title={
          userForm.mode === 'create'
            ? 'Create ERP User Account'
            : `Edit User & Access — ${userForm.fullName}`
        }
        subtitle="Configure identity, organization units, access scope, and granular module permissions."
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              disabled={savingForm}
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="admin-user-form"
              disabled={savingForm}
              className="rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {savingForm
                ? 'Saving...'
                : userForm.mode === 'create'
                  ? 'Create User'
                  : 'Save Changes'}
            </button>
          </>
        }
      >
        <form
          id="admin-user-form"
          onSubmit={handleSubmitUserModal}
          className="space-y-3.5"
        >
          {formError && (
            <div
              ref={formErrorRef}
              className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {formError}
            </div>
          )}

          {/* Identity Fields */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={userForm.fullName}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, fullName: e.target.value }))
                }
                placeholder="e.g. Dr. Neha Verma"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Official Email *
              </label>
              <input
                type="email"
                required
                value={userForm.email}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, email: e.target.value }))
                }
                placeholder="name@swarrnim.edu.in"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Employee Code{' '}
                <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                type="text"
                value={userForm.employeeCode}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, employeeCode: e.target.value }))
                }
                placeholder="Optional (e.g. EMP-104)"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Designation{' '}
                <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                type="text"
                value={userForm.designation}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, designation: e.target.value }))
                }
                placeholder="e.g. Associate Professor"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Mobile Number{' '}
                <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                type="text"
                value={userForm.mobileNumber}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, mobileNumber: e.target.value }))
                }
                placeholder="e.g. +91 9876543210"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Enrollment No.{' '}
                <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                type="text"
                value={userForm.enrollmentNo}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, enrollmentNo: e.target.value }))
                }
                placeholder="Optional (if applicable)"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Program{' '}
                <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                type="text"
                value={userForm.program}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, program: e.target.value }))
                }
                placeholder="e.g. B.Tech CSE / Academic Affairs"
                className={INPUT_CLASS}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Gender
                </label>
                <select
                  value={userForm.gender}
                  onChange={(e) =>
                    setUserForm((p) => ({ ...p, gender: e.target.value }))
                  }
                  className={INPUT_CLASS}
                >
                  <option value="">Optional</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Blood Group
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={userForm.bloodGroup}
                  onChange={(e) =>
                    setUserForm((p) => ({ ...p, bloodGroup: e.target.value }))
                  }
                  placeholder="e.g. O+"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Photo URL{' '}
                <span className="font-normal text-slate-400">(Optional https:// URL)</span>
              </label>
              <input
                type="url"
                value={userForm.photoUrl}
                onChange={(e) =>
                  setUserForm((p) => ({ ...p, photoUrl: e.target.value }))
                }
                placeholder="https://..."
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Temporary Password (Create Mode) */}
          {userForm.mode === 'create' && (
            <PasswordGeneratorField
              label="Temporary Password (leave blank to auto-generate strong password)"
              mode={userForm.passwordMode}
              onModeChange={(mode) =>
                setUserForm((p) => ({ ...p, passwordMode: mode }))
              }
              value={userForm.password}
              onChange={(val) =>
                setUserForm((p) => ({ ...p, password: val }))
              }
              visible={showCreatePw}
              onToggleVisible={() => setShowCreatePw((v) => !v)}
            />
          )}

          {/* Role, Access Scope, Organizational Units & Permissions */}
          <div className="space-y-2.5 rounded-md border border-slate-200 bg-white p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                <span className="text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                  Access Scope &amp; Unit Assignment
                </span>
              </div>
              {selectedModalRole && (
                <button
                  type="button"
                  onClick={() =>
                    setUserForm((p) => ({
                      ...p,
                      accessScope: getDefaultAccessScopeForRole(
                        selectedModalRole.code,
                      ),
                      permissions: getDefaultPermissionsForRole(
                        selectedModalRole.code,
                      ),
                    }))
                  }
                  className="text-[10.5px] font-semibold text-blue-600 hover:underline"
                >
                  Reset to {selectedModalRole.code} defaults
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  ERP Role *
                </label>
                <select
                  required
                  disabled={
                    userForm.mode === 'edit' &&
                    userForm.userId === currentUser?.userId
                  }
                  value={userForm.roleId}
                  onChange={(e) => handleRoleChangeInModal(e.target.value)}
                  className={`${INPUT_CLASS} disabled:bg-slate-100`}
                >
                  <option value="">Select Role</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Access Scope *
                </label>
                <select
                  value={userForm.accessScope}
                  onChange={(e) => {
                    const nextScope = e.target.value as AccessScope;
                    setFormError(null);
                    setUserForm((p) => {
                      const changed = Boolean(
                        p.mode === 'edit' &&
                          p.initialAssignment &&
                          nextScope !== p.initialAssignment.accessScope,
                      );
                      let derivedInstituteId = p.instituteId;
                      if (
                        (nextScope === 'INSTITUTE' || nextScope === 'DEPARTMENT') &&
                        !derivedInstituteId &&
                        p.departmentId
                      ) {
                        const selectedDept = departments.find(
                          (d) => String(d.id) === p.departmentId,
                        );
                        if (selectedDept?.parentId) {
                          const parentInst = instituteOptions.find(
                            (inst) => inst.id === selectedDept.parentId,
                          );
                          if (parentInst) {
                            derivedInstituteId = String(parentInst.id);
                          }
                        }
                      }
                      return {
                        ...p,
                        accessScope: nextScope,
                        instituteId: derivedInstituteId,
                        resetEffectiveFrom: changed ? true : p.resetEffectiveFrom,
                      };
                    });
                  }}
                  className={INPUT_CLASS}
                >
                  {ACCESS_SCOPES.map((sc) => (
                    <option key={sc} value={sc}>
                      {ACCESS_SCOPE_LABELS[sc].label}
                    </option>
                  ))}
                </select>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  {ACCESS_SCOPE_LABELS[userForm.accessScope].description}
                </p>
              </div>
            </div>

            {/* Dynamic Organizational Unit Selectors (Always Visible Near Access Scope) */}
            <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/70 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="text-[10.5px] font-bold tracking-wider text-slate-600 uppercase">
                  Organizational Unit Assignments
                </p>
                {userForm.accessScope === 'INSTITUTE' && (
                  <span className="text-[10px] font-semibold text-blue-700">
                    Institute selection required for Specific Institute scope
                  </span>
                )}
                {userForm.accessScope === 'DEPARTMENT' && (
                  <span className="text-[10px] font-semibold text-blue-700">
                    Department selection required for Specific Department scope
                  </span>
                )}
                {userForm.accessScope === 'OFFICE_BRANCH' && (
                  <span className="text-[10px] font-semibold text-blue-700">
                    Office / Branch selection required for Specific Office / Branch scope
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Institute{' '}
                    {userForm.accessScope === 'INSTITUTE' ? (
                      <span className="text-rose-600">*</span>
                    ) : (
                      <span className="font-normal text-slate-400">
                        (Optional)
                      </span>
                    )}
                  </label>
                  <select
                    value={userForm.instituteId}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setFormError(null);
                      setUserForm((p) => {
                        const changed = Boolean(
                          p.mode === 'edit' &&
                            p.initialAssignment &&
                            nextVal !== p.initialAssignment.instituteId,
                        );
                        return {
                          ...p,
                          instituteId: nextVal,
                          resetEffectiveFrom: changed ? true : p.resetEffectiveFrom,
                        };
                      });
                    }}
                    className={`${INPUT_CLASS} ${
                      userForm.accessScope === 'INSTITUTE' && !userForm.instituteId
                        ? 'border-blue-400 ring-1 ring-blue-500/20'
                        : ''
                    }`}
                  >
                    <option value="">
                      {userForm.accessScope === 'INSTITUTE'
                        ? 'Select Institute...'
                        : 'None'}
                    </option>
                    {instituteOptions.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                  {instituteOptions.length === 0 && (
                    <p className="mt-1 text-[10px] font-medium text-amber-700">
                      No active institutes found — add an institute in Org Units first
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Department{' '}
                    {userForm.accessScope === 'DEPARTMENT' ? (
                      <span className="text-rose-600">*</span>
                    ) : (
                      <span className="font-normal text-slate-400">
                        (Optional)
                      </span>
                    )}
                  </label>
                  <select
                    value={userForm.departmentId}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setFormError(null);
                      setUserForm((p) => {
                        const changed = Boolean(
                          p.mode === 'edit' &&
                            p.initialAssignment &&
                            nextVal !== p.initialAssignment.departmentId,
                        );
                        const chosenDept = departmentOptions.find(
                          (d) => String(d.id) === nextVal,
                        );
                        const matchedParentInst =
                          chosenDept?.parentId &&
                          instituteOptions.some((i) => i.id === chosenDept.parentId)
                            ? String(chosenDept.parentId)
                            : p.instituteId;
                        return {
                          ...p,
                          departmentId: nextVal,
                          instituteId:
                            p.instituteId || !nextVal
                              ? p.instituteId
                              : matchedParentInst,
                          resetEffectiveFrom: changed ? true : p.resetEffectiveFrom,
                        };
                      });
                    }}
                    className={`${INPUT_CLASS} ${
                      userForm.accessScope === 'DEPARTMENT' && !userForm.departmentId
                        ? 'border-blue-400 ring-1 ring-blue-500/20'
                        : ''
                    }`}
                  >
                    <option value="">
                      {userForm.accessScope === 'DEPARTMENT'
                        ? 'Select Department...'
                        : 'None'}
                    </option>
                    {(() => {
                      const scopedDepts = userForm.instituteId
                        ? departmentOptions.filter(
                            (d) =>
                              String(d.parentId ?? '') === userForm.instituteId ||
                              String(d.id) === userForm.departmentId,
                          )
                        : departmentOptions;
                      const listToRender =
                        scopedDepts.length > 0 ? scopedDepts : departmentOptions;
                      return listToRender.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} — {d.name}
                        </option>
                      ));
                    })()}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Office / Branch{' '}
                    {userForm.accessScope === 'OFFICE_BRANCH' ? (
                      <span className="text-rose-600">*</span>
                    ) : (
                      <span className="font-normal text-slate-400">
                        (Optional)
                      </span>
                    )}
                  </label>
                  <select
                    value={userForm.officeId}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setFormError(null);
                      setUserForm((p) => {
                        const changed = Boolean(
                          p.mode === 'edit' &&
                            p.initialAssignment &&
                            nextVal !== p.initialAssignment.officeId,
                        );
                        return {
                          ...p,
                          officeId: nextVal,
                          resetEffectiveFrom: changed ? true : p.resetEffectiveFrom,
                        };
                      });
                    }}
                    className={`${INPUT_CLASS} ${
                      userForm.accessScope === 'OFFICE_BRANCH' && !userForm.officeId
                        ? 'border-blue-400 ring-1 ring-blue-500/20'
                        : ''
                    }`}
                  >
                    <option value="">
                      {userForm.accessScope === 'OFFICE_BRANCH'
                        ? 'Select Office / Branch...'
                        : 'None'}
                    </option>
                    {officeBranchOptions.map((d) => (
                      <option key={d.id} value={d.id}>
                        [{d.type}] {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Module Permissions Matrix */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded border border-slate-200 bg-slate-50/70 p-2">
                <p className="mb-1 text-[10.5px] font-bold text-slate-700">
                  Notesheets Module
                </p>
                <div className="space-y-1 text-[11px] text-slate-700">
                  {(
                    [
                      ['view', 'View'],
                      ['create', 'Create'],
                      ['approve', 'Approve / Endorse'],
                      ['export', 'Export / PDF'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={userForm.permissions.notesheets[key]}
                        onChange={(e) =>
                          setUserForm((p) => ({
                            ...p,
                            permissions: {
                              ...p.permissions,
                              notesheets: {
                                ...p.permissions.notesheets,
                                [key]: e.target.checked,
                              },
                            },
                          }))
                        }
                        className="rounded border-slate-300"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="rounded border border-slate-200 bg-slate-50/70 p-2">
                <p className="mb-1 text-[10.5px] font-bold text-slate-700">
                  Reports &amp; Audit
                </p>
                <div className="space-y-1 text-[11px] text-slate-700">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={userForm.permissions.reports.view}
                      onChange={(e) =>
                        setUserForm((p) => ({
                          ...p,
                          permissions: {
                            ...p.permissions,
                            reports: {
                              ...p.permissions.reports,
                              view: e.target.checked,
                            },
                          },
                        }))
                      }
                      className="rounded border-slate-300"
                    />
                    <span>View Reports</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={userForm.permissions.reports.export}
                      onChange={(e) =>
                        setUserForm((p) => ({
                          ...p,
                          permissions: {
                            ...p.permissions,
                            reports: {
                              ...p.permissions.reports,
                              export: e.target.checked,
                            },
                          },
                        }))
                      }
                      className="rounded border-slate-300"
                    />
                    <span>Export Reports</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={userForm.permissions.audit.view}
                      onChange={(e) =>
                        setUserForm((p) => ({
                          ...p,
                          permissions: {
                            ...p.permissions,
                            audit: { view: e.target.checked },
                          },
                        }))
                      }
                      className="rounded border-slate-300"
                    />
                    <span>View Audit Trail</span>
                  </label>
                </div>
              </div>

              <div className="rounded border border-slate-200 bg-slate-50/70 p-2">
                <p className="mb-1 text-[10.5px] font-bold text-slate-700">
                  Administration
                </p>
                <div className="space-y-1 text-[11px] text-slate-700">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={userForm.permissions.users.manage}
                      onChange={(e) =>
                        setUserForm((p) => ({
                          ...p,
                          permissions: {
                            ...p.permissions,
                            users: { manage: e.target.checked },
                          },
                        }))
                      }
                      className="rounded border-slate-300"
                    />
                    <span>Manage Users</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={userForm.permissions.organization.setup}
                      onChange={(e) =>
                        setUserForm((p) => ({
                          ...p,
                          permissions: {
                            ...p.permissions,
                            organization: { setup: e.target.checked },
                          },
                        }))
                      }
                      className="rounded border-slate-300"
                    />
                    <span>Org Setup</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {userForm.mode === 'edit' && (
            <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50/70 p-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-amber-900 uppercase">
                  Assignment Visibility &amp; Transfer Cutoff
                </span>
                <span className="font-mono text-[10.5px] font-semibold text-amber-800">
                  Effective From:{' '}
                  {userForm.currentEffectiveFrom
                    ? formatDateTime(userForm.currentEffectiveFrom)
                    : 'Not Set'}
                </span>
              </div>
              <label className="flex items-start gap-2 text-[11px] font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={userForm.resetEffectiveFrom}
                  onChange={(e) =>
                    setUserForm((p) => ({
                      ...p,
                      resetEffectiveFrom: e.target.checked,
                    }))
                  }
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  Reset data visibility from reassignment time (hide prior unit
                  records for this user; preserved in Admin &amp; DB)
                </span>
              </label>
              <div>
                <input
                  type="text"
                  maxLength={255}
                  value={userForm.assignmentReason}
                  onChange={(e) =>
                    setUserForm((p) => ({
                      ...p,
                      assignmentReason: e.target.value,
                    }))
                  }
                  placeholder="Optional transfer / reassignment note (logged in assignment history)"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          )}

          <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/70 p-2.5">
            <label className="flex items-start gap-2 text-xs font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={userForm.canViewPriorHistory}
                onChange={(e) =>
                  setUserForm((p) => ({
                    ...p,
                    canViewPriorHistory: e.target.checked,
                  }))
                }
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                Allow Read-Only Access to Prior Assignment History
              </span>
            </label>
            <p className="pl-5 text-[10.5px] leading-snug text-slate-500">
              Grants read-only visibility strictly to notesheets from this
              user&apos;s prior assignment period(s). No approvals, edits, or
              routing changes are allowed on prior records, and toggling this is
              recorded in audit logs.
            </p>
          </div>

          <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50/50 p-2.5">
            <label className="flex items-start gap-2 text-xs font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={userForm.canRouteDirectRegistrar}
                onChange={(e) =>
                  setUserForm((p) => ({
                    ...p,
                    canRouteDirectRegistrar: e.target.checked,
                  }))
                }
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                Allow Direct-to-Registrar Routing (Cross-Unit / Committee)
              </span>
            </label>
            <p className="pl-5 text-[10.5px] leading-snug text-slate-600">
              Permits initiating cross-department or committee notesheets
              directly to Registrar Office (bypassing home HOD/HOI). Standard
              home-department proposals still require HOD/HOI approval, and
              changes are logged in audit logs.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              disabled={
                userForm.mode === 'edit' &&
                userForm.userId === currentUser?.userId
              }
              checked={userForm.isActive}
              onChange={(e) =>
                setUserForm((p) => ({ ...p, isActive: e.target.checked }))
              }
              className="rounded border-slate-300"
            />
            {userForm.mode === 'create'
              ? 'Account Active Immediately'
              : 'Account Active'}
          </label>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => !resetting && setResetTarget(null)}
        title="Reset User Password"
        subtitle={
          resetTarget
            ? `${resetTarget.fullName} (${resetTarget.email})`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={resetting}
              onClick={() => setResetTarget(null)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="admin-reset-pw-form"
              disabled={resetting}
              className="rounded-md bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {resetting ? 'Updating...' : 'Reset Password'}
            </button>
          </>
        }
      >
        <form
          id="admin-reset-pw-form"
          onSubmit={handleResetPassword}
          className="space-y-3"
        >
          {resetError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {resetError}
            </div>
          )}

          <PasswordGeneratorField
            label="New Password (leave blank to auto-generate strong password)"
            mode={resetPasswordMode}
            onModeChange={setResetPasswordMode}
            value={resetPasswordValue}
            onChange={setResetPasswordValue}
            visible={showResetPw}
            onToggleVisible={() => setShowResetPw((v) => !v)}
          />
        </form>
      </Modal>

      {/* Bulk Staff Users Import / Create Modal */}
      <Modal
        open={bulkOpen}
        onClose={() => !bulkSubmitting && setBulkOpen(false)}
        title="Bulk Create / Import Staff Users"
        subtitle="Passwords left blank are automatically generated using strong 12-character temporary passwords for instant CSV export."
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              disabled={bulkSubmitting}
              onClick={() => setBulkOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="button"
              disabled={bulkSubmitting}
              onClick={() => void handleRunBulkUsers()}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {bulkSubmitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {bulkSubmitting ? 'Creating Users...' : 'Create Bulk Users'}
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
            <div>
              <p className="font-semibold text-slate-800">
                CSV Columns (password optional — auto-generated if empty):
              </p>
              <p className="mt-0.5 font-mono text-[10.5px] text-slate-600">
                full_name, email, role_code, employee_code, institute_code, department_code, office_code, designation, phone, password
              </p>
            </div>
            <button
              type="button"
              onClick={() => void adminApi.downloadUsersTemplate()}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
            >
              <Download className="h-3.5 w-3.5" />
              Sample CSV
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Option A: Upload CSV File
              </label>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  setBulkCsvFile(e.target.files?.[0] ?? null);
                  setBulkError(null);
                }}
                className="block w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Option B: Paste Lines (Name, Email, RoleCode, DeptCode)
              </label>
              <textarea
                rows={3}
                value={bulkQuickText}
                onChange={(e) => {
                  setBulkQuickText(e.target.value);
                  setBulkError(null);
                }}
                placeholder="Dr. A. Patel, a.patel@swarrnim.edu.in, FACULTY, CSE&#10;Prof. R. Shah, r.shah@swarrnim.edu.in, HOD, CSE"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
          </div>

          {bulkError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-700">
              {bulkError}
            </div>
          )}

          {bulkResult && (
            <div className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="font-bold text-slate-900">
                  Summary ({bulkResult.totalRows} rows):
                </span>
                <Badge tone="emerald" size="xs" rounded="md">
                  Created: {bulkResult.createdCount}
                </Badge>
                <Badge tone="amber" size="xs" rounded="md">
                  Skipped: {bulkResult.skippedCount}
                </Badge>
                <Badge tone="rose" size="xs" rounded="md">
                  Errors: {bulkResult.errorCount}
                </Badge>
              </div>

              {bulkResult.createdCredentials.length > 0 && (
                <CredentialsReadyBanner
                  credentials={bulkResult.createdCredentials}
                  filenamePrefix="staff_bulk_credentials"
                />
              )}

              {bulkResult.errors.length > 0 && (
                <ul className="list-disc pl-4 text-[11px] text-rose-700">
                  {bulkResult.errors.slice(0, 6).map((err, i) => (
                    <li key={i}>
                      Row {err.rowNumber} ({err.email}): {err.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
