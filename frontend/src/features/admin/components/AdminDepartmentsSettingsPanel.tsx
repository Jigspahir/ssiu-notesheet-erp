import { Building2, Plus, ServerCog } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Badge,
  DataGrid,
  Modal,
  type DataGridColumn,
} from '../../../shared/components';
import type { DepartmentType } from '../../../types/notesheet.types';
import {
  adminApi,
  type AdminDepartmentRecord,
  type AdminOverviewResult,
  type AdminSystemInfo,
} from '../api/admin.api';

interface AdminDepartmentsSettingsPanelProps {
  onMutated?: () => void;
  managedByOverview?: boolean;
  initialOverview?: AdminOverviewResult | null;
  initialLoading?: boolean;
}

const INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none';

export function AdminDepartmentsSettingsPanel({
  onMutated,
  managedByOverview = false,
  initialOverview = null,
  initialLoading = false,
}: AdminDepartmentsSettingsPanelProps) {
  const [departments, setDepartments] = useState<AdminDepartmentRecord[]>([]);
  const [systemInfo, setSystemInfo] = useState<AdminSystemInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deptForm, setDeptForm] = useState({
    code: '',
    name: '',
    type: 'DEPARTMENT' as DepartmentType,
    parentId: '',
  });
  const hydratedOverviewRef = useRef(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [depts, sys] = await Promise.all([
        adminApi.listDepartments(),
        adminApi.getSystemInfo(),
      ]);
      setDepartments(depts);
      setSystemInfo(sys);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load departments and system configuration',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (managedByOverview && !hydratedOverviewRef.current) {
      if (initialOverview) {
        setDepartments(initialOverview.departments);
        setSystemInfo(initialOverview.systemInfo);
        setLoading(false);
        hydratedOverviewRef.current = true;
      } else {
        setLoading(initialLoading);
      }
      return;
    }
    if (!managedByOverview) {
      void loadData();
    }
  }, [initialLoading, initialOverview, loadData, managedByOverview]);

  const handleCreateDepartment = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!deptForm.code.trim() || !deptForm.name.trim()) {
      setFormError('Department code and name are required.');
      return;
    }
    setCreating(true);
    try {
      const created = await adminApi.createDepartment({
        code: deptForm.code.trim().toUpperCase(),
        name: deptForm.name.trim(),
        type: deptForm.type,
        parentId: deptForm.parentId ? Number(deptForm.parentId) : null,
      });
      setAddOpen(false);
      setDeptForm({ code: '', name: '', type: 'DEPARTMENT', parentId: '' });
      setNotice(`Added department ${created.code} — ${created.name}.`);
      await loadData();
      onMutated?.();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to create department',
      );
    } finally {
      setCreating(false);
    }
  };

  const handleToggleDepartment = async (dept: AdminDepartmentRecord) => {
    setError(null);
    setNotice(null);
    try {
      const updated = await adminApi.updateDepartment(dept.id, {
        isActive: !dept.isActive,
      });
      setDepartments((prev) =>
        prev.map((d) => (d.id === updated.id ? { ...d, isActive: updated.isActive } : d)),
      );
      setNotice(
        `${updated.isActive ? 'Activated' : 'Deactivated'} department ${updated.code}.`,
      );
      onMutated?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update department',
      );
    }
  };

  const deptColumns = useMemo<Array<DataGridColumn<AdminDepartmentRecord>>>(
    () => [
      {
        key: 'code',
        header: 'Code',
        className: 'font-mono font-semibold text-blue-700',
        render: (row) => row.code,
      },
      {
        key: 'name',
        header: 'Department / Institute / Office Name',
        render: (row) => (
          <span className="font-medium text-slate-900">{row.name}</span>
        ),
      },
      {
        key: 'type',
        header: 'Type',
        render: (row) => (
          <Badge tone="slate" size="xs" rounded="md">
            {row.type}
          </Badge>
        ),
      },
      {
        key: 'parent',
        header: 'Parent Institute',
        className: 'text-[11.5px] text-slate-600',
        render: (row) =>
          row.parent ? `${row.parent.code} — ${row.parent.name}` : '—',
      },
      {
        key: 'status',
        header: 'Status',
        align: 'center',
        render: (row) => (
          <button
            type="button"
            onClick={() => void handleToggleDepartment(row)}
            title={row.isActive ? 'Click to deactivate' : 'Click to activate'}
          >
            <Badge
              tone={row.isActive ? 'emerald' : 'rose'}
              size="xs"
              rounded="md"
            >
              {row.isActive ? 'Active' : 'Inactive'}
            </Badge>
          </button>
        ),
      },
    ],
    [],
  );

  const instituteOptions = departments.filter((d) => d.type === 'INSTITUTE');

  return (
    <div className="space-y-4">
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

      {/* Departments Management */}
      <section className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-blue-600" />
            <div>
              <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
                Departments, Institutes &amp; Offices
              </h2>
              <p className="text-[11px] text-slate-500">
                Manage academic departments and administrative offices scoped to{' '}
                {systemInfo?.university?.code ?? 'SSIU'}.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setAddOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Department
          </button>
        </div>

        <DataGrid
          compact
          columns={deptColumns}
          data={departments}
          rowKey={(row) => row.id}
          loading={loading}
          emptyTitle="No departments configured"
          emptyDescription="Add an institute, department, or administrative office."
        />
      </section>

      {/* University & System Settings */}
      <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
          <ServerCog className="h-4 w-4 text-indigo-600" />
          <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
            University Profile &amp; System Configuration
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50/70 p-3 text-xs">
            <p className="text-[10.5px] font-bold tracking-wider text-slate-500 uppercase">
              University Tenant
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-[11px] text-slate-500">Code</span>
                <p className="font-mono font-semibold text-slate-900">
                  {systemInfo?.university?.code ?? '—'}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-slate-500">Domain</span>
                <p className="font-medium text-slate-900">
                  {systemInfo?.university?.domain ?? '—'}
                </p>
              </div>
              <div className="col-span-2">
                <span className="text-[11px] text-slate-500">Official Name</span>
                <p className="font-semibold text-slate-900">
                  {systemInfo?.university?.name ?? '—'}
                </p>
              </div>
              <div className="col-span-2">
                <span className="text-[11px] text-slate-500">Campus Address</span>
                <p className="text-slate-700">
                  {systemInfo?.university?.address ?? '—'}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50/70 p-3 text-xs">
            <p className="text-[10.5px] font-bold tracking-wider text-slate-500 uppercase">
              Runtime &amp; Security Settings
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-[11px] text-slate-500">MySQL SSL</span>
                <p>
                  <Badge
                    tone={
                      systemInfo?.configuration.databaseSslEnabled
                        ? 'emerald'
                        : 'amber'
                    }
                    size="xs"
                    rounded="md"
                  >
                    {systemInfo?.configuration.databaseSslEnabled
                      ? 'Enabled (TLS)'
                      : 'Disabled'}
                  </Badge>
                </p>
              </div>
              <div>
                <span className="text-[11px] text-slate-500">JWT Session</span>
                <p className="font-mono font-semibold text-slate-900">
                  {systemInfo?.configuration.jwtExpiresIn ?? '8h'}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-slate-500">Max Upload</span>
                <p className="font-semibold text-slate-900">
                  {systemInfo?.configuration.maxAttachmentSizeMb ?? 25} MB
                </p>
              </div>
              <div>
                <span className="text-[11px] text-slate-500">CORS Origin</span>
                <p
                  className="truncate font-mono text-[11px] text-slate-700"
                  title={systemInfo?.configuration.corsOrigin}
                >
                  {systemInfo?.configuration.corsOrigin ?? '—'}
                </p>
              </div>
              <div className="col-span-2">
                <span className="text-[11px] text-slate-500">
                  Approval Workflow Chain
                </span>
                <p className="mt-0.5 font-mono text-[11px] font-semibold text-indigo-800">
                  {systemInfo?.configuration.workflowOrder.join(' -> ') ??
                    'FACULTY -> HOD -> HOI -> RO_OFFICE -> VICE_PRESIDENT'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Modal
        open={addOpen}
        onClose={() => !creating && setAddOpen(false)}
        title="Add Department / Office"
        subtitle="Creates a new department/office in defaultdb and records an audit_logs entry."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={creating}
              onClick={() => setAddOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="admin-create-dept-form"
              disabled={creating}
              className="rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {creating ? 'Saving...' : 'Create Department'}
            </button>
          </>
        }
      >
        <form
          id="admin-create-dept-form"
          onSubmit={handleCreateDepartment}
          className="space-y-3"
        >
          {formError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Code *
              </label>
              <input
                type="text"
                required
                value={deptForm.code}
                onChange={(e) =>
                  setDeptForm((p) => ({
                    ...p,
                    code: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="e.g. IT"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Type
              </label>
              <select
                value={deptForm.type}
                onChange={(e) =>
                  setDeptForm((p) => ({
                    ...p,
                    type: e.target.value as DepartmentType,
                  }))
                }
                className={INPUT_CLASS}
              >
                <option value="DEPARTMENT">DEPARTMENT</option>
                <option value="INSTITUTE">INSTITUTE</option>
                <option value="OFFICE">OFFICE</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
              Department / Office Name *
            </label>
            <input
              type="text"
              required
              value={deptForm.name}
              onChange={(e) =>
                setDeptForm((p) => ({ ...p, name: e.target.value }))
              }
              placeholder="e.g. Information Technology"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
              Parent Institute (Optional)
            </label>
            <select
              value={deptForm.parentId}
              onChange={(e) =>
                setDeptForm((p) => ({ ...p, parentId: e.target.value }))
              }
              className={INPUT_CLASS}
            >
              <option value="">None (Top-level)</option>
              {instituteOptions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.code} — {inst.name}
                </option>
              ))}
            </select>
          </div>
        </form>
      </Modal>
    </div>
  );
}
