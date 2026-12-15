import {
  Building2,
  Edit3,
  ExternalLink,
  Globe2,
  Loader2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { TenantLogo } from '../../../components/TenantLogo';
import { useTenant } from '../../../context/TenantContext';
import { Badge, Modal } from '../../../shared/components';
import type {
  SuperAdminTenantItem,
  TenantDomainProvisioningResult,
} from '../../../types/notesheet.types';
import { buildTenantPortalUrl } from '../../../utils/tenant';
import { adminApi } from '../api/admin.api';

interface TenantFormState {
  mode: 'create' | 'edit';
  tenantId?: number;
  slug: string;
  code: string;
  name: string;
  shortName: string;
  tagline: string;
  logoUrl: string;
  domain: string;
  address: string;
  isActive: boolean;
  adminFullName: string;
  adminEmail: string;
  adminPassword: string;
  defaultDepartmentName: string;
  defaultDepartmentCode: string;
}

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const RESERVED_SLUGS = new Set([
  'www',
  'erp',
  'app',
  'api',
  'admin',
  'portal',
  'mail',
  'support',
  'billing',
  'status',
]);
const CODE_PATTERN = /^[A-Z0-9_-]{2,50}$/;

function normalizeSlugLive(raw: string, stripTrailingHyphen = false): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+/, '');
  return stripTrailingHyphen ? cleaned.replace(/-+$/, '') : cleaned;
}

function normalizeCodeLive(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

const INPUT_CLASS =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 focus:outline-none';

function createInitialForm(): TenantFormState {
  return {
    mode: 'create',
    slug: '',
    code: '',
    name: '',
    shortName: '',
    tagline: '',
    logoUrl: '',
    domain: '',
    address: '',
    isActive: true,
    adminFullName: '',
    adminEmail: '',
    adminPassword: '',
    defaultDepartmentName: 'General Administration',
    defaultDepartmentCode: 'GEN_ADMIN',
  };
}

interface AdminTenantsPanelProps {
  managedByOverview?: boolean;
  initialTenants?: SuperAdminTenantItem[];
  initialLoading?: boolean;
  initialColdStartHint?: string | null;
  initialError?: string | null;
  onMutated?: () => void;
}

export function AdminTenantsPanel({
  managedByOverview = false,
  initialTenants,
  initialLoading = false,
  initialColdStartHint = null,
  initialError = null,
  onMutated,
}: AdminTenantsPanelProps = {}) {
  const { tenant: activeTenant, refreshTenant } = useTenant();
  const [tenants, setTenants] = useState<SuperAdminTenantItem[]>(
    initialTenants ?? [],
  );
  const [loading, setLoading] = useState(
    managedByOverview ? initialLoading : true,
  );
  const [coldStartHint, setColdStartHint] = useState<string | null>(
    initialColdStartHint,
  );
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'emerald' | 'amber'>('emerald');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<TenantFormState>(createInitialForm);
  const [saving, setSaving] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!managedByOverview) return;
    if (initialTenants) {
      setTenants(initialTenants);
    }
    setLoading(initialLoading);
    setColdStartHint(initialColdStartHint);
    if (initialError !== undefined) {
      setError(initialError);
    }
  }, [
    managedByOverview,
    initialTenants,
    initialLoading,
    initialColdStartHint,
    initialError,
  ]);

  const loadTenants = useCallback(async () => {
    setLoading(true);
    setColdStartHint(null);
    setError(null);
    try {
      const list = await adminApi.listTenants({
        retries: 2,
        slowThresholdMs: 8000,
        onSlowRequest: () =>
          setColdStartHint('Waking up backend server...'),
        onRetrying: (attempt, max) =>
          setColdStartHint(
            `Waking up backend server... (retrying ${attempt}/${max})`,
          ),
      });
      setTenants(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load university tenants',
      );
    } finally {
      setLoading(false);
      setColdStartHint(null);
    }
  }, []);

  useEffect(() => {
    if (managedByOverview) return;
    void loadTenants();
  }, [managedByOverview, loadTenants]);

  const openCreateModal = () => {
    setFormError(null);
    setForm(createInitialForm());
    setModalOpen(true);
  };

  const openEditModal = (t: SuperAdminTenantItem) => {
    setFormError(null);
    setForm({
      mode: 'edit',
      tenantId: t.id,
      slug: t.slug,
      code: t.code,
      name: t.name,
      shortName: t.shortName ?? '',
      tagline: t.tagline ?? '',
      logoUrl: t.logoUrl ?? '',
      domain: t.domain ?? '',
      address: t.address ?? '',
      isActive: t.isActive,
      adminFullName: '',
      adminEmail: '',
      adminPassword: '',
      defaultDepartmentName: 'General Administration',
      defaultDepartmentCode: 'GEN_ADMIN',
    });
    setModalOpen(true);
  };

  const applyProvisioningBanner = (
    prefix: string,
    prov: TenantDomainProvisioningResult,
  ) => {
    if (prov.status === 'provisioned') {
      setNoticeTone('emerald');
      setNotice(
        `${prefix} · Provisioned ${prov.domain} (Cloudflare DNS: ${prov.cloudflare.status}, Vercel: ${prov.vercel.status}).`,
      );
    } else if (prov.status === 'partial') {
      setNoticeTone('amber');
      setNotice(
        `${prefix} · Partial domain setup for ${prov.domain} — Cloudflare (${prov.cloudflare.status}): ${prov.cloudflare.message} · Vercel (${prov.vercel.status}): ${prov.vercel.message}`,
      );
    } else {
      setNoticeTone('amber');
      setNotice(
        `${prefix} · Manual setup required for ${prov.domain} (CNAME ${prov.cnameRecord} -> ${prov.cnameTarget}, DNS only): ${prov.cloudflare.message} / ${prov.vercel.message}`,
      );
    }
  };

  const handleRetryProvisioning = async (tenantItem: SuperAdminTenantItem) => {
    setRetryingId(tenantItem.id);
    setError(null);
    setNotice(null);
    try {
      const prov = await adminApi.retryTenantDomainProvisioning(tenantItem.id);
      applyProvisioningBanner(
        `Domain setup check for '${tenantItem.name}' (${tenantItem.slug})`,
        prov,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Unable to retry domain setup for '${tenantItem.slug}'`,
      );
    } finally {
      setRetryingId(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedSlug = normalizeSlugLive(form.slug, true);
    const trimmedCode =
      form.mode === 'edit'
        ? form.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
        : normalizeCodeLive(form.code);
    const trimmedName = form.name.trim();
    const normalizedAdminEmail = form.adminEmail.trim().toLowerCase();

    if (trimmedSlug !== form.slug || trimmedCode !== form.code) {
      setForm((p) => ({
        ...p,
        slug: trimmedSlug,
        code: trimmedCode,
        adminEmail: normalizedAdminEmail,
      }));
    }

    if (!trimmedSlug || !trimmedCode || !trimmedName) {
      setFormError('Subdomain slug, university code, and name are required.');
      return;
    }

    if (!SLUG_PATTERN.test(trimmedSlug) || RESERVED_SLUGS.has(trimmedSlug)) {
      setFormError(
        'Subdomain slug must be 2–63 lowercase letters, numbers, or hyphens (and cannot use reserved names like erp, www, api, or admin).',
      );
      return;
    }

    if (!CODE_PATTERN.test(trimmedCode)) {
      setFormError(
        'University code must be 2–50 uppercase letters, numbers, underscores, or hyphens.',
      );
      return;
    }

    const trimmedLogoUrl = form.logoUrl.trim();
    if (
      trimmedLogoUrl &&
      !/^(https?:\/\/.+|\/.+)/i.test(trimmedLogoUrl)
    ) {
      setFormError(
        'Custom Logo URL must be a valid https://, http://, or relative / image path.',
      );
      return;
    }

    if (form.mode === 'create') {
      if (
        !form.adminFullName.trim() ||
        !normalizedAdminEmail ||
        form.adminPassword.length < 8
      ) {
        setFormError(
          'Initial University Admin name, valid email, and password (min 8 chars) are required.',
        );
        return;
      }
    }

    setSaving(true);
    setNotice(null);
    setNoticeTone('emerald');
    try {
      if (form.mode === 'create') {
        const created = await adminApi.createTenant({
          slug: trimmedSlug,
          code: trimmedCode,
          name: trimmedName,
          shortName: form.shortName.trim() || null,
          tagline: form.tagline.trim() || null,
          logoUrl: form.logoUrl.trim() || null,
          domain: form.domain.trim() || null,
          address: form.address.trim() || null,
          adminFullName: form.adminFullName.trim(),
          adminEmail: normalizedAdminEmail,
          adminPassword: form.adminPassword,
          defaultDepartmentName: form.defaultDepartmentName.trim() || null,
          defaultDepartmentCode: form.defaultDepartmentCode.trim().toUpperCase() || null,
        });
        const prov = created.provisioning;
        if (!prov) {
          setNoticeTone('emerald');
          setNotice(
            `Created university portal '${created.name}' (${created.slug}) with initial admin ${normalizedAdminEmail}.`,
          );
        } else {
          applyProvisioningBanner(
            `Created '${created.name}' (${created.slug}) with admin ${normalizedAdminEmail}`,
            prov,
          );
        }
      } else if (form.tenantId) {
        const updated = await adminApi.updateTenant(form.tenantId, {
          slug: trimmedSlug,
          code: trimmedCode,
          name: trimmedName,
          shortName: form.shortName.trim() || null,
          tagline: form.tagline.trim() || null,
          logoUrl: form.logoUrl.trim() || null,
          domain: form.domain.trim() || null,
          address: form.address.trim() || null,
          isActive: form.isActive,
        });
        setNotice(`Updated university '${updated.name}' (${updated.slug}).`);
        if (activeTenant?.id === updated.id) {
          await refreshTenant();
        }
      }
      setModalOpen(false);
      if (!managedByOverview) {
        await loadTenants();
      }
      onMutated?.();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save university tenant',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Globe2 className="h-4 w-4 text-fuchsia-600" />
            University SaaS Tenants
          </h2>
          <p className="text-[11.5px] text-slate-500">
            Manage subdomain-isolated university workspaces, branding, and initial tenant administrators.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-800 focus-visible:ring-2 focus-visible:ring-fuchsia-500 focus-visible:outline-none"
        >
          <Plus className="h-3.5 w-3.5" />
          Add University Tenant
        </button>
      </div>

      {notice && (
        <div
          className={`rounded-md border px-3 py-2 text-xs font-medium ${
            noticeTone === 'amber'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white py-10 text-xs text-slate-500">
          <div className="flex items-center">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-fuchsia-600" />
            <span>Loading university tenants...</span>
          </div>
          {coldStartHint && (
            <p className="text-[11px] font-medium text-amber-700">
              {coldStartHint}
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {tenants.map((t) => {
            const portalUrl = buildTenantPortalUrl(t.slug);
            return (
              <div
                key={t.id}
                className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1">
                      <TenantLogo
                        tenant={t}
                        variant="square"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-xs font-bold text-slate-900">
                          {t.name}
                        </h3>
                        <Badge
                          tone={t.isActive ? 'emerald' : 'rose'}
                          size="xs"
                          rounded="md"
                        >
                          {t.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Subdomain:{' '}
                        <span className="font-mono font-semibold text-violet-700">
                          {t.slug}
                        </span>{' '}
                        &middot; Code:{' '}
                        <strong className="text-slate-700">{t.code}</strong>
                      </p>
                      {t.tagline && (
                        <p className="mt-0.5 truncate text-[10.5px] text-slate-500">
                          {t.tagline}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditModal(t)}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-fuchsia-200 hover:bg-fuchsia-50/60 hover:text-fuchsia-800"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-3 text-slate-600 tabular-nums">
                    <span>
                      <strong>{t.stats.usersCount}</strong> Users
                    </span>
                    <span>
                      <strong>{t.stats.departmentsCount}</strong> Org Units
                    </span>
                    <span>
                      <strong>{t.stats.notesheetsCount}</strong> Notesheets
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={retryingId === t.id}
                      onClick={() => void handleRetryProvisioning(t)}
                      title={`Verify or retry Cloudflare DNS & Vercel domain provisioning for ${t.slug}.erp.jaymurlidhargroup.co.in`}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-800 disabled:opacity-50"
                    >
                      {retryingId === t.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      {retryingId === t.id ? 'Checking...' : 'Retry Domain Setup'}
                    </button>

                    <a
                      href={portalUrl}
                      target="_blank"
                      rel="noreferrer"
                      title={portalUrl}
                      className="inline-flex items-center gap-1 font-semibold text-blue-700 transition hover:text-fuchsia-700 hover:underline"
                    >
                      <Building2 className="h-3 w-3" />
                      Open Portal
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={
          form.mode === 'create'
            ? 'Onboard University Tenant'
            : `Edit University — ${form.code}`
        }
        subtitle="Configure subdomain slug, branding, and tenant administrator access."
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
              form="superadmin-tenant-form"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-800 focus-visible:ring-2 focus-visible:ring-fuchsia-500 focus-visible:outline-none disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving
                ? form.mode === 'create'
                  ? 'Creating Portal...'
                  : 'Saving...'
                : form.mode === 'create'
                  ? 'Create University Portal'
                  : 'Save Changes'}
            </button>
          </>
        }
      >
        <form
          id="superadmin-tenant-form"
          onSubmit={handleSubmit}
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
                Subdomain Slug *
              </label>
              <input
                type="text"
                required
                disabled={form.mode === 'edit' && form.slug === 'ssiu'}
                value={form.slug}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    slug: normalizeSlugLive(e.target.value),
                  }))
                }
                onBlur={() =>
                  setForm((p) => ({
                    ...p,
                    slug: normalizeSlugLive(p.slug, true),
                  }))
                }
                placeholder="e.g. parul or ganpat"
                className={`${INPUT_CLASS} font-mono disabled:bg-slate-100`}
              />
              <p className="mt-0.5 truncate text-[10px] text-slate-500">
                Portal:{' '}
                <span className="font-mono font-medium text-blue-700">
                  https://{normalizeSlugLive(form.slug, true) || '<slug>'}.erp.jaymurlidhargroup.co.in
                </span>
              </p>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                University Code *
              </label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    code: normalizeCodeLive(e.target.value),
                  }))
                }
                placeholder="e.g. PU"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Full University Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) =>
                  setForm((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="e.g. Parul University"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Short Name
              </label>
              <input
                type="text"
                value={form.shortName}
                onChange={(e) =>
                  setForm((p) => ({ ...p, shortName: e.target.value }))
                }
                placeholder="e.g. Parul University"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Portal Tagline
              </label>
              <input
                type="text"
                value={form.tagline}
                onChange={(e) =>
                  setForm((p) => ({ ...p, tagline: e.target.value }))
                }
                placeholder="e.g. NAAC A++ Accredited University"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Custom Logo URL{' '}
                <span className="font-normal text-slate-400">
                  (Optional https:// or / image path)
                </span>
              </label>
              <input
                type="text"
                value={form.logoUrl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, logoUrl: e.target.value }))
                }
                placeholder="https://example.edu.in/logo.png"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Official Domain
              </label>
              <input
                type="text"
                value={form.domain}
                onChange={(e) =>
                  setForm((p) => ({ ...p, domain: e.target.value }))
                }
                placeholder="e.g. paruluniversity.ac.in"
                className={INPUT_CLASS}
              />
            </div>

            {form.mode === 'edit' && (
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    disabled={form.slug === 'ssiu'}
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, isActive: e.target.checked }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span>Portal Active</span>
                </label>
              </div>
            )}
          </div>

          {form.mode === 'create' && (
            <div className="space-y-2 rounded-md border border-violet-200 bg-violet-50/40 p-2.5">
              <p className="text-[10.5px] font-bold tracking-wider text-violet-900 uppercase">
                Initial University ERP Admin &amp; Default Unit
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Admin Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.adminFullName}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, adminFullName: e.target.value }))
                    }
                    placeholder="e.g. Dr. University Admin"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Admin Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={form.adminEmail}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        adminEmail: e.target.value.toLowerCase().replace(/\s+/g, ''),
                      }))
                    }
                    onBlur={() =>
                      setForm((p) => ({
                        ...p,
                        adminEmail: p.adminEmail.trim().toLowerCase(),
                      }))
                    }
                    placeholder="admin@university.edu.in"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Temporary Password (min 8) *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={8}
                    value={form.adminPassword}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, adminPassword: e.target.value }))
                    }
                    placeholder="Minimum 8 characters"
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Default Admin Office Name
                  </label>
                  <input
                    type="text"
                    value={form.defaultDepartmentName}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        defaultDepartmentName: e.target.value,
                      }))
                    }
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
