import {
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../../../context/AuthContext';
import {
  Badge,
  DataGrid,
  Modal,
  TooltipButton,
  type DataGridColumn,
} from '../../../shared/components';
import { formatDateTime } from '../../../utils/formatters';
import {
  adminApi,
  type AdminDepartmentRecord,
  type AdminOverviewResult,
  type AdminRoleOption,
  type AdminUser,
} from '../api/admin.api';

interface AdminUsersPanelProps {
  onMutated?: () => void;
  managedByOverview?: boolean;
  initialOverview?: AdminOverviewResult | null;
  initialLoading?: boolean;
}

const INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none';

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
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 25, totalPages: 1 });

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | 'true' | 'false'>('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [savingUserId, setSavingUserId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create user modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [showCreatePw, setShowCreatePw] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    fullName: '',
    email: '',
    password: '',
    roleId: '',
    departmentId: '',
    employeeCode: '',
    designation: '',
    isActive: true,
  });

  // Reset password modal state
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const hydratedOverviewRef = useRef(false);

  const applyRolesAndDepts = useCallback(
    (roleList: AdminRoleOption[], deptList: AdminDepartmentRecord[]) => {
      setRoles(roleList);
      setDepartments(deptList);
      const facultyRole = roleList.find((r) => r.code === 'FACULTY') ?? roleList[0];
      if (facultyRole) {
        setNewUserForm((p) => ({
          ...p,
          roleId: p.roleId || String(facultyRole.id),
        }));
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

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listUsers({
        search: search.trim() || undefined,
        roleId: roleFilter ? Number(roleFilter) : undefined,
        departmentId: deptFilter ? Number(deptFilter) : undefined,
        isActive:
          statusFilter === '' ? undefined : statusFilter === 'true',
        page,
        limit: 25,
      });
      setUsers(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users');
    } finally {
      setLoading(false);
    }
  }, [deptFilter, page, roleFilter, search, statusFilter]);

  useEffect(() => {
    const isDefaultQuery =
      !search.trim() &&
      !roleFilter &&
      !deptFilter &&
      statusFilter === '' &&
      page === 1;

    if (managedByOverview && isDefaultQuery && !hydratedOverviewRef.current) {
      if (initialOverview) {
        setUsers(initialOverview.users.data);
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
    deptFilter,
    initialLoading,
    initialOverview,
    loadUsers,
    managedByOverview,
    page,
    roleFilter,
    search,
    statusFilter,
  ]);

  const handleQuickPatch = async (
    target: AdminUser,
    patch: { roleId?: number; departmentId?: number | null; isActive?: boolean },
    successText: string,
  ) => {
    setSavingUserId(target.id);
    setError(null);
    setNotice(null);
    try {
      const updated = await adminApi.updateUser(target.id, patch);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice(successText);
      onMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user');
    } finally {
      setSavingUserId(null);
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!newUserForm.fullName.trim() || !newUserForm.email.trim()) {
      setCreateError('Full name and official email are required.');
      return;
    }
    if (newUserForm.password.length < 8) {
      setCreateError('Password must be at least 8 characters.');
      return;
    }
    if (!newUserForm.roleId) {
      setCreateError('Select a role.');
      return;
    }

    setCreating(true);
    try {
      const created = await adminApi.createUser({
        fullName: newUserForm.fullName.trim(),
        email: newUserForm.email.trim(),
        password: newUserForm.password,
        roleId: Number(newUserForm.roleId),
        departmentId: newUserForm.departmentId
          ? Number(newUserForm.departmentId)
          : null,
        employeeCode: newUserForm.employeeCode.trim() || null,
        designation: newUserForm.designation.trim() || null,
        isActive: newUserForm.isActive,
      });
      setCreateOpen(false);
      setNewUserForm((p) => ({
        ...p,
        fullName: '',
        email: '',
        password: '',
        employeeCode: '',
        designation: '',
        isActive: true,
      }));
      setNotice(`Created user ${created.fullName} (${created.email}).`);
      await loadUsers();
      onMutated?.();
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Unable to create user',
      );
    } finally {
      setCreating(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    if (resetPasswordValue.length < 8) {
      setResetError('New password must be at least 8 characters.');
      return;
    }
    setResetting(true);
    try {
      await adminApi.updateUser(resetTarget.id, {
        password: resetPasswordValue,
      });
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
        render: (row) => (
          <div className="min-w-[180px]">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-900">{row.fullName}</span>
              {row.id === currentUser?.userId && (
                <Badge tone="indigo" size="xs" rounded="md">
                  You
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-600">{row.email}</p>
            {(row.employeeCode || row.designation) && (
              <p className="text-[10.5px] text-slate-400">
                {[row.employeeCode, row.designation].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        ),
      },
      {
        key: 'role',
        header: 'Role Assignment',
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
            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11.5px] font-medium text-slate-800 disabled:bg-slate-100 focus:border-blue-500 focus:outline-none"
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
        key: 'department',
        header: 'Department / Office',
        render: (row) => (
          <select
            aria-label={`Department for ${row.fullName}`}
            disabled={savingUserId === row.id}
            value={row.departmentId ?? ''}
            onChange={(e) => {
              const val = e.target.value;
              const nextDeptId = val ? Number(val) : null;
              const nextDept = departments.find((d) => d.id === nextDeptId);
              void handleQuickPatch(
                row,
                { departmentId: nextDeptId },
                `Updated department for ${row.email} to ${nextDept ? nextDept.code : 'Unassigned'}.`,
              );
            }}
            className="max-w-[200px] rounded border border-slate-300 bg-white px-2 py-1 text-[11.5px] text-slate-800 disabled:bg-slate-100 focus:border-blue-500 focus:outline-none"
          >
            <option value="">Unassigned</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        ),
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
          <div className="flex items-center justify-center">
            <TooltipButton
              tooltip="Reset Password"
              onClick={() => {
                setResetTarget(row);
                setResetPasswordValue('');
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
    [currentUser?.userId, departments, roles, savingUserId],
  );

  return (
    <div className="space-y-3">
      {/* Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, email, employee code..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-2.5 pl-8 text-xs focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code}
              </option>
            ))}
          </select>

          <select
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="max-w-[190px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as '' | 'true' | 'false');
              setPage(1);
            }}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="true">Active Only</option>
            <option value="false">Inactive Only</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void loadUsers()}
            title="Refresh users"
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setShowCreatePw(false);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Create User
          </button>
        </div>
      </div>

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

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Create ERP User Account"
        subtitle="Creates a user with bcrypt-hashed password and logs the action to audit_logs."
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button
              type="button"
              disabled={creating}
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="admin-create-user-form"
              disabled={creating}
              className="rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create User'}
            </button>
          </>
        }
      >
        <form
          id="admin-create-user-form"
          onSubmit={handleCreateUser}
          className="space-y-3"
        >
          {createError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {createError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={newUserForm.fullName}
                onChange={(e) =>
                  setNewUserForm((p) => ({ ...p, fullName: e.target.value }))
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
                value={newUserForm.email}
                onChange={(e) =>
                  setNewUserForm((p) => ({ ...p, email: e.target.value }))
                }
                placeholder="name@swarrnim.edu.in"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Role *
              </label>
              <select
                required
                value={newUserForm.roleId}
                onChange={(e) =>
                  setNewUserForm((p) => ({ ...p, roleId: e.target.value }))
                }
                className={INPUT_CLASS}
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
                Department / Office
              </label>
              <select
                value={newUserForm.departmentId}
                onChange={(e) =>
                  setNewUserForm((p) => ({
                    ...p,
                    departmentId: e.target.value,
                  }))
                }
                className={INPUT_CLASS}
              >
                <option value="">None / University-wide</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Employee Code
              </label>
              <input
                type="text"
                value={newUserForm.employeeCode}
                onChange={(e) =>
                  setNewUserForm((p) => ({
                    ...p,
                    employeeCode: e.target.value,
                  }))
                }
                placeholder="e.g. SSIU-FAC-002"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Designation
              </label>
              <input
                type="text"
                value={newUserForm.designation}
                onChange={(e) =>
                  setNewUserForm((p) => ({ ...p, designation: e.target.value }))
                }
                placeholder="e.g. Associate Professor"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
              Temporary Password (min 8 chars) *
            </label>
            <div className="relative">
              <input
                type={showCreatePw ? 'text' : 'password'}
                required
                minLength={8}
                value={newUserForm.password}
                onChange={(e) =>
                  setNewUserForm((p) => ({ ...p, password: e.target.value }))
                }
                placeholder="Enter temporary password"
                className={`${INPUT_CLASS} pr-9`}
              />
              <button
                type="button"
                onClick={() => setShowCreatePw((v) => !v)}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
              >
                {showCreatePw ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={newUserForm.isActive}
              onChange={(e) =>
                setNewUserForm((p) => ({ ...p, isActive: e.target.checked }))
              }
              className="rounded border-slate-300"
            />
            Account Active Immediately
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
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
              New Password (minimum 8 characters)
            </label>
            <div className="relative">
              <input
                type={showResetPw ? 'text' : 'password'}
                required
                minLength={8}
                value={resetPasswordValue}
                onChange={(e) => setResetPasswordValue(e.target.value)}
                placeholder="Enter new password"
                className={`${INPUT_CLASS} pr-9`}
              />
              <button
                type="button"
                onClick={() => setShowResetPw((v) => !v)}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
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
    </div>
  );
}
