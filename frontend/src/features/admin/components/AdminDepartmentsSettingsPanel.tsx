import { Building2, Pencil, Plus, Search, ServerCog } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import type { BadgeTone } from '../../../constants/notesheet.constants';
import {
  Badge,
  DataGrid,
  Modal,
  type DataGridColumn,
} from '../../../shared/components';
import type { DepartmentType } from '../../../types/notesheet.types';
import { DEPARTMENT_TYPE_META } from '../../../utils/permissions';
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
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none';

const UNIT_TYPE_BADGE_TONE: Record<DepartmentType, BadgeTone> = {
  INSTITUTE: 'indigo',
  DEPARTMENT: 'blue',
  OFFICE: 'amber',
  BRANCH: 'purple',
};

const UNIT_TYPES: DepartmentType[] = ['INSTITUTE', 'DEPARTMENT', 'OFFICE', 'BRANCH'];

interface UnitModalState {
  mode: 'create' | 'edit';
  unitId?: number;
  code: string;
  name: string;
  type: DepartmentType;
  parentId: string;
  isActive: boolean;
  allowDirectRegistrar: boolean;
}

const EMPTY_UNIT_FORM: UnitModalState = {
  mode: 'create',
  code: '',
  name: '',
  type: 'DEPARTMENT',
  parentId: '',
  isActive: true,
  allowDirectRegistrar: false,
};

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

  // Filters
  const [typeFilter, setTypeFilter] = useState<'' | DepartmentType>('');
  const [statusFilter, setStatusFilter] = useState<'' | 'active' | 'inactive'>('');
  const [search, setSearch] = useState('');

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [unitForm, setUnitForm] = useState<UnitModalState>(EMPTY_UNIT_FORM);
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
          : 'Unable to load organizational units and system configuration',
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

  const openCreateModal = () => {
    setFormError(null);
    setUnitForm({
      ...EMPTY_UNIT_FORM,
      type: typeFilter || 'DEPARTMENT',
    });
    setModalOpen(true);
  };

  const openEditModal = useCallback((row: AdminDepartmentRecord) => {
    setFormError(null);
    setUnitForm({
      mode: 'edit',
      unitId: row.id,
      code: row.code,
      name: row.name,
      type: row.type,
      parentId: row.parentId ? String(row.parentId) : '',
      isActive: row.isActive,
      allowDirectRegistrar: Boolean(row.allowDirectRegistrar),
    });
    setModalOpen(true);
  }, []);

  const handleSaveUnit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedCode = unitForm.code.trim().toUpperCase();
    const trimmedName = unitForm.name.trim();
    if (!trimmedCode || !trimmedName) {
      setFormError('Unit code and name are required.');
      return;
    }

    setSaving(true);
    try {
      const parentId = unitForm.parentId ? Number(unitForm.parentId) : null;
      if (unitForm.mode === 'create') {
        const created = await adminApi.createDepartment({
          code: trimmedCode,
          name: trimmedName,
          type: unitForm.type,
          parentId,
          isActive: unitForm.isActive,
          allowDirectRegistrar: unitForm.allowDirectRegistrar,
        });
        setNotice(
          `Created ${DEPARTMENT_TYPE_META[created.type].label.toLowerCase()} ${created.code} — ${created.name}.`,
        );
      } else if (unitForm.unitId) {
        const updated = await adminApi.updateDepartment(unitForm.unitId, {
          code: trimmedCode,
          name: trimmedName,
          type: unitForm.type,
          parentId,
          isActive: unitForm.isActive,
          allowDirectRegistrar: unitForm.allowDirectRegistrar,
        });
        setNotice(
          `Updated ${DEPARTMENT_TYPE_META[updated.type].label.toLowerCase()} ${updated.code} — ${updated.name}.`,
        );
      }
      setModalOpen(false);
      await loadData();
      onMutated?.();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save organizational unit',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDepartment = useCallback(
    async (dept: AdminDepartmentRecord) => {
      setError(null);
      setNotice(null);
      try {
        const updated = await adminApi.updateDepartment(dept.id, {
          isActive: !dept.isActive,
        });
        setDepartments((prev) =>
          prev.map((d) =>
            d.id === updated.id ? { ...d, isActive: updated.isActive } : d,
          ),
        );
        setNotice(
          `${updated.isActive ? 'Activated' : 'Deactivated'} ${updated.code} (${updated.name}).`,
        );
        onMutated?.();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to update organizational unit',
        );
      }
    },
    [onMutated],
  );

  const countsByType = useMemo(() => {
    const map: Record<DepartmentType, number> = {
      INSTITUTE: 0,
      DEPARTMENT: 0,
      OFFICE: 0,
      BRANCH: 0,
    };
    for (const d of departments) {
      if (d.type in map) {
        map[d.type] += 1;
      }
    }
    return map;
  }, [departments]);

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return departments.filter((d) => {
      if (typeFilter && d.type !== typeFilter) return false;
      if (statusFilter === 'active' && !d.isActive) return false;
      if (statusFilter === 'inactive' && d.isActive) return false;
      if (
        q &&
        !d.code.toLowerCase().includes(q) &&
        !d.name.toLowerCase().includes(q) &&
        !(d.parent?.name.toLowerCase().includes(q) || d.parent?.code.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [departments, search, statusFilter, typeFilter]);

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
        header: 'Organizational Unit Name',
        render: (row) => (
          <div>
            <span className="font-medium text-slate-900">{row.name}</span>
            {row.allowDirectRegistrar && (
              <span className="ml-1.5 rounded border border-amber-200 bg-amber-50 px-1 py-0.2 text-[9.5px] font-semibold text-amber-800">
                Direct R.O Allowed
              </span>
            )}
          </div>
        ),
      },
      {
        key: 'type',
        header: 'Type',
        render: (row) => (
          <Badge
            tone={UNIT_TYPE_BADGE_TONE[row.type] ?? 'slate'}
            size="xs"
            rounded="md"
          >
            {row.type}
          </Badge>
        ),
      },
      {
        key: 'parent',
        header: 'Parent Institute / Unit',
        className: 'text-[11.5px] text-slate-600',
        render: (row) =>
          row.parent
            ? `${row.parent.code} — ${row.parent.name}`
            : 'University-wide',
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
      {
        key: 'actions',
        header: 'Actions',
        align: 'center',
        sticky: 'right',
        render: (row) => (
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => openEditModal(row)}
              title={`Edit ${row.code}`}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              <Pencil className="h-3 w-3" />
              Edit
            </button>
          </div>
        ),
      },
    ],
    [handleToggleDepartment, openEditModal],
  );

  const parentOptions = useMemo(
    () =>
      departments.filter(
        (d) =>
          d.id !== unitForm.unitId &&
          (d.type === 'INSTITUTE' || d.type === 'OFFICE' || !d.parentId),
      ),
    [departments, unitForm.unitId],
  );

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

      {/* Organizational Units Management */}
      <section className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-blue-600" />
            <div>
              <h2 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
                Organizational Units (Institutes, Departments, Offices &amp; Branches)
              </h2>
              <p className="text-[11px] text-slate-500">
                Create, edit, link parent institutes, and activate/deactivate
                units dynamically for {systemInfo?.university?.code ?? 'SSIU'}.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Unit
          </button>
        </div>

        {/* Type Filter Pills & Search */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-y border-slate-100 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTypeFilter('')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                typeFilter === ''
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              All ({departments.length})
            </button>
            {UNIT_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  typeFilter === t
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {DEPARTMENT_TYPE_META[t].plural} ({countsByType[t]})
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px]">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code or unit..."
                className="w-full rounded-md border border-slate-300 bg-white py-1 pr-2.5 pl-8 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as '' | 'active' | 'inactive')
              }
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>
        </div>

        <DataGrid
          compact
          columns={deptColumns}
          data={filteredUnits}
          rowKey={(row) => row.id}
          loading={loading}
          emptyTitle="No organizational units match"
          emptyDescription="Add an institute, department, office, or branch, or clear filters."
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
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={
          unitForm.mode === 'create'
            ? 'Add Organizational Unit'
            : `Edit Unit (${unitForm.code})`
        }
        subtitle="Changes are persisted immediately and recorded in audit_logs."
        maxWidthClass="max-w-md"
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
              form="admin-unit-form"
              disabled={saving}
              className="rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving
                ? 'Saving...'
                : unitForm.mode === 'create'
                  ? 'Create Unit'
                  : 'Save Changes'}
            </button>
          </>
        }
      >
        <form id="admin-unit-form" onSubmit={handleSaveUnit} className="space-y-3">
          {formError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Unit Code *
              </label>
              <input
                type="text"
                required
                value={unitForm.code}
                onChange={(e) =>
                  setUnitForm((p) => ({
                    ...p,
                    code: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="e.g. IT, ACC_OFF, BR_WEST"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Unit Type *
              </label>
              <select
                value={unitForm.type}
                onChange={(e) =>
                  setUnitForm((p) => ({
                    ...p,
                    type: e.target.value as DepartmentType,
                  }))
                }
                className={INPUT_CLASS}
              >
                {UNIT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {DEPARTMENT_TYPE_META[t].label} ({t})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
              Unit Name *
            </label>
            <input
              type="text"
              required
              value={unitForm.name}
              onChange={(e) =>
                setUnitForm((p) => ({ ...p, name: e.target.value }))
              }
              placeholder="e.g. School of Engineering / Accounts Office"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-700">
              Parent Institute / Unit (Optional)
            </label>
            <select
              value={unitForm.parentId}
              onChange={(e) =>
                setUnitForm((p) => ({ ...p, parentId: e.target.value }))
              }
              className={INPUT_CLASS}
            >
              <option value="">None (University-wide / Top-level)</option>
              {parentOptions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  [{inst.type}] {inst.code} — {inst.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={unitForm.isActive}
                onChange={(e) =>
                  setUnitForm((p) => ({ ...p, isActive: e.target.checked }))
                }
                className="rounded border-slate-300"
              />
              Active in ERP selectors
            </label>

            <label className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50/50 p-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={unitForm.allowDirectRegistrar}
                onChange={(e) =>
                  setUnitForm((p) => ({
                    ...p,
                    allowDirectRegistrar: e.target.checked,
                  }))
                }
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                <strong className="font-semibold text-slate-900">
                  Allow Direct-to-Registrar Routing
                </strong>
                <span className="block text-[10.5px] text-slate-600">
                  Enable for Committees or Central Cells whose proposals may route
                  directly to Registrar Office.
                </span>
              </span>
            </label>
          </div>
        </form>
      </Modal>
    </div>
  );
}
