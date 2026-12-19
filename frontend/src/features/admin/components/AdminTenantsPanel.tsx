import {
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe2,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogIn,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { TenantLogo } from '../../../components/TenantLogo';
import { useTenant } from '../../../context/TenantContext';
import { Badge, Modal } from '../../../shared/components';
import type {
  BillingCycle,
  BulkCreateTenantUsersResponse,
  CredentialCsvRow,
  OnboardingSummary,
  SubscriptionPaymentStatus,
  SubscriptionPlan,
  SuperAdminTenantItem,
  SuperAdminTenantUserItem,
  SuperAdminTenantUsersResponse,
  TenantDomainProvisioningResult,
  TenantRolesAndUnitsResponse,
} from '../../../types/notesheet.types';
import { downloadOnboardingCredentialsAndSetupCsv } from '../../../utils/credentials-csv';
import {
  buildTenantImpersonateUrl,
  buildTenantPortalUrl,
} from '../../../utils/tenant';
import { adminApi } from '../api/admin.api';
import { CredentialsReadyBanner } from './CredentialsReadyBanner';
import { TenantBillingModal } from './TenantBillingModal';

const PLAN_QUOTA_DEFAULTS: Record<SubscriptionPlan, string> = {
  TRIAL: '100',
  STARTER: '250',
  PRO: '500',
  ENTERPRISE: '1000',
};

function getPaymentBadgeTone(
  status: SubscriptionPaymentStatus,
): 'emerald' | 'blue' | 'amber' | 'rose' {
  switch (status) {
    case 'PAID':
      return 'emerald';
    case 'TRIAL':
      return 'blue';
    case 'DUE':
      return 'amber';
    case 'OVERDUE':
    default:
      return 'rose';
  }
}

function getPlanBadgeTone(
  plan: SubscriptionPlan,
): 'slate' | 'blue' | 'purple' | 'emerald' {
  switch (plan) {
    case 'ENTERPRISE':
      return 'purple';
    case 'PRO':
      return 'emerald';
    case 'STARTER':
      return 'blue';
    case 'TRIAL':
    default:
      return 'slate';
  }
}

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
  allowSelfPasswordChange: boolean;
  seedStandardStructure: boolean;
  planName: SubscriptionPlan;
  maxUsers: string;
  billingCycle: BillingCycle;
  annualAmount: string;
  subscriptionStartDate: string;
  subscriptionEndDate: string;
  paymentStatus: SubscriptionPaymentStatus;
  autoSuspendOnExpiry: boolean;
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
  const start = new Date();
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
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
    allowSelfPasswordChange: true,
    seedStandardStructure: true,
    planName: 'TRIAL',
    maxUsers: '100',
    billingCycle: 'ANNUAL',
    annualAmount: '0',
    subscriptionStartDate: start.toISOString().slice(0, 10),
    subscriptionEndDate: end.toISOString().slice(0, 10),
    paymentStatus: 'TRIAL',
    autoSuspendOnExpiry: false,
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
  onTenantUpdated?: (updated: SuperAdminTenantItem) => void;
  onMutated?: () => void;
}

export function AdminTenantsPanel({
  managedByOverview = false,
  initialTenants,
  initialLoading = false,
  initialColdStartHint = null,
  initialError = null,
  onTenantUpdated,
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

  const [usersModalTenant, setUsersModalTenant] =
    useState<SuperAdminTenantItem | null>(null);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [usersResponse, setUsersResponse] =
    useState<SuperAdminTenantUsersResponse | null>(null);
  const [userSearch, setUserSearch] = useState('');

  const [resetTargetUser, setResetTargetUser] =
    useState<SuperAdminTenantUserItem | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetSaving, setResetSaving] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  const [statusConfirmTenant, setStatusConfirmTenant] =
    useState<SuperAdminTenantItem | null>(null);
  const [statusNextActive, setStatusNextActive] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [panelCredentials, setPanelCredentials] = useState<CredentialCsvRow[]>(
    [],
  );
  const [impersonatingId, setImpersonatingId] = useState<number | null>(null);
  const [impersonationFallbackUrl, setImpersonationFallbackUrl] = useState<
    string | null
  >(null);
  const [togglingPolicyId, setTogglingPolicyId] = useState<number | null>(null);
  const [billingModalTenant, setBillingModalTenant] =
    useState<SuperAdminTenantItem | null>(null);
  const [seedingId, setSeedingId] = useState<number | null>(null);
  const [onboardingResult, setOnboardingResult] = useState<{
    slug: string;
    credential: CredentialCsvRow;
    summary: OnboardingSummary;
  } | null>(null);

  const [directoryCredentials, setDirectoryCredentials] = useState<
    CredentialCsvRow[]
  >([]);
  const [directoryMode, setDirectoryMode] = useState<
    'list' | 'create' | 'bulk'
  >('list');
  const [rolesAndUnits, setRolesAndUnits] =
    useState<TenantRolesAndUnitsResponse | null>(null);
  const [createUserForm, setCreateUserForm] = useState({
    fullName: '',
    email: '',
    roleId: '',
    departmentId: '',
    employeeCode: '',
    designation: '',
    password: '',
    autoGeneratePassword: true,
  });
  const [creatingTenantUser, setCreatingTenantUser] = useState(false);
  const [createTenantUserError, setCreateTenantUserError] = useState<
    string | null
  >(null);

  const [bulkCsvFile, setBulkCsvFile] = useState<File | null>(null);
  const [bulkQuickText, setBulkQuickText] = useState('');
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResult, setBulkResult] =
    useState<BulkCreateTenantUsersResponse | null>(null);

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
      allowSelfPasswordChange: t.allowSelfPasswordChange ?? true,
      seedStandardStructure: true,
      planName: t.planName ?? 'TRIAL',
      maxUsers: String(t.maxUsers ?? 100),
      billingCycle: t.billingCycle ?? 'ANNUAL',
      annualAmount: String(t.annualAmount ?? 0),
      subscriptionStartDate: t.subscriptionStartDate ?? '',
      subscriptionEndDate: t.subscriptionEndDate ?? '',
      paymentStatus: t.paymentStatus ?? 'TRIAL',
      autoSuspendOnExpiry: Boolean(t.autoSuspendOnExpiry),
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

  const openUsersDirectory = async (tenantItem: SuperAdminTenantItem) => {
    setUsersModalTenant(tenantItem);
    setUsersLoading(true);
    setUsersError(null);
    setUsersResponse(null);
    setUserSearch('');
    setResetTargetUser(null);
    setResetPasswordValue('');
    setShowResetPassword(false);
    setResetError(null);
    setResetSuccess(null);
    setDirectoryCredentials([]);
    setDirectoryMode('list');
    setRolesAndUnits(null);
    setCreateTenantUserError(null);
    setBulkError(null);
    setBulkResult(null);
    setBulkCsvFile(null);
    setBulkQuickText('');
    try {
      const [res, lookups] = await Promise.all([
        adminApi.listTenantUsers(tenantItem.id),
        adminApi.getTenantRolesAndUnits(tenantItem.id),
      ]);
      setUsersResponse(res);
      setRolesAndUnits(lookups);
      const defaultRole =
        lookups.roles.find((r) => r.code === 'FACULTY') ?? lookups.roles[0];
      setCreateUserForm({
        fullName: '',
        email: '',
        roleId: defaultRole ? String(defaultRole.id) : '',
        departmentId: '',
        employeeCode: '',
        designation: '',
        password: '',
        autoGeneratePassword: true,
      });
    } catch (err) {
      setUsersError(
        err instanceof Error
          ? err.message
          : 'Unable to load university user directory',
      );
    } finally {
      setUsersLoading(false);
    }
  };

  const handleCreateTenantUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!usersModalTenant) return;
    setCreateTenantUserError(null);
    if (!createUserForm.fullName.trim() || !createUserForm.email.trim()) {
      setCreateTenantUserError('Full name and email are required.');
      return;
    }
    if (
      !createUserForm.autoGeneratePassword &&
      createUserForm.password.trim().length < 8
    ) {
      setCreateTenantUserError(
        'Password must be at least 8 characters when auto-generate is off.',
      );
      return;
    }

    setCreatingTenantUser(true);
    try {
      const selectedDept = rolesAndUnits?.orgUnits.find(
        (u) => String(u.id) === createUserForm.departmentId,
      );
      const res = await adminApi.createTenantUser(usersModalTenant.id, {
        fullName: createUserForm.fullName.trim(),
        email: createUserForm.email.trim().toLowerCase(),
        roleId: createUserForm.roleId
          ? Number(createUserForm.roleId)
          : undefined,
        instituteId:
          selectedDept?.type === 'INSTITUTE'
            ? selectedDept.id
            : selectedDept?.parentId ?? null,
        departmentId:
          selectedDept?.type === 'DEPARTMENT' ? selectedDept.id : null,
        officeId:
          selectedDept &&
          (selectedDept.type === 'OFFICE' || selectedDept.type === 'BRANCH')
            ? selectedDept.id
            : null,
        employeeCode: createUserForm.employeeCode.trim() || null,
        designation: createUserForm.designation.trim() || null,
        password: createUserForm.autoGeneratePassword
          ? undefined
          : createUserForm.password,
        autoGeneratePassword: createUserForm.autoGeneratePassword,
      });
      setUsersResponse((prev) =>
        prev
          ? {
              ...prev,
              totalCount: prev.totalCount + 1,
              activeCount: prev.activeCount + (res.user.isActive ? 1 : 0),
              users: [res.user, ...prev.users],
            }
          : prev,
      );
      setDirectoryCredentials([res.credential]);
      setResetSuccess(
        `Created ${res.user.fullName} (${res.user.email}) with a generated temporary password.`,
      );
      setDirectoryMode('list');
      setCreateUserForm((p) => ({
        ...p,
        fullName: '',
        email: '',
        employeeCode: '',
        designation: '',
        password: '',
      }));
      onMutated?.();
    } catch (err) {
      setCreateTenantUserError(
        err instanceof Error ? err.message : 'Unable to create university user',
      );
    } finally {
      setCreatingTenantUser(false);
    }
  };

  const handleBulkTenantUsers = async () => {
    if (!usersModalTenant) return;
    setBulkError(null);
    setBulkResult(null);

    if (!bulkCsvFile && !bulkQuickText.trim()) {
      setBulkError(
        'Upload a CSV file or paste user lines (Full Name, Email, RoleCode, DeptCode).',
      );
      return;
    }

    setBulkSubmitting(true);
    try {
      let summary: BulkCreateTenantUsersResponse;
      if (bulkCsvFile) {
        summary = await adminApi.bulkImportTenantUsersCsv(
          usersModalTenant.id,
          bulkCsvFile,
        );
      } else {
        const parsedRows = bulkQuickText
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            const [fullName, email, roleCode, departmentCode, employeeCode] =
              line.split(',').map((c) => c.trim());
            return {
              fullName: fullName || '',
              email: email || '',
              roleCode: roleCode || 'FACULTY',
              departmentCode: departmentCode || null,
              employeeCode: employeeCode || null,
              autoGeneratePassword: true,
            };
          });
        summary = await adminApi.bulkCreateTenantUsers(
          usersModalTenant.id,
          parsedRows,
        );
      }
      setBulkResult(summary);
      if (summary.createdCredentials.length > 0) {
        setDirectoryCredentials(summary.createdCredentials);
        const refreshed = await adminApi.listTenantUsers(usersModalTenant.id);
        setUsersResponse(refreshed);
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

  const handleLoginAsAdmin = async (tenantItem: SuperAdminTenantItem) => {
    setImpersonatingId(tenantItem.id);
    setError(null);
    setImpersonationFallbackUrl(null);
    const popup = window.open('', '_blank');
    try {
      const res = await adminApi.impersonateTenantAdmin(tenantItem.id);
      const launchUrl = buildTenantImpersonateUrl(
        res.tenantSlug,
        res.accessToken,
      );
      if (popup && !popup.closed) {
        popup.opener = null;
        popup.location.href = launchUrl;
      } else {
        setImpersonationFallbackUrl(launchUrl);
      }
      setNoticeTone('emerald');
      setNotice(
        `Super Admin impersonation session issued (30m) for ${res.universityName} (${res.targetAdmin.email}).`,
      );
    } catch (err) {
      if (popup && !popup.closed) {
        popup.close();
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to launch University Admin session',
      );
    } finally {
      setImpersonatingId(null);
    }
  };

  const handleToggleSelfPasswordPolicy = async (
    tenantItem: SuperAdminTenantItem,
  ) => {
    setTogglingPolicyId(tenantItem.id);
    setError(null);
    setNotice(null);
    const nextAllowed = !(tenantItem.allowSelfPasswordChange ?? true);
    try {
      const updated = await adminApi.updateTenantPasswordPolicy(
        tenantItem.id,
        nextAllowed,
      );
      setTenants((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      onTenantUpdated?.(updated);
      if (activeTenant?.id === updated.id) {
        await refreshTenant();
      }
      onMutated?.();
      setNoticeTone(nextAllowed ? 'emerald' : 'amber');
      setNotice(
        `Self-service password change is now ${nextAllowed ? 'ENABLED' : 'DISABLED (Admin Reset Only)'} for ${updated.name}.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update password change policy',
      );
    } finally {
      setTogglingPolicyId(null);
    }
  };

  const handleSeedStructure = async (tenantItem: SuperAdminTenantItem) => {
    setSeedingId(tenantItem.id);
    setError(null);
    setNotice(null);
    try {
      const res = await adminApi.seedTenantDefaultStructure(tenantItem.id);
      setTenants((prev) =>
        prev.map((item) => (item.id === res.tenant.id ? res.tenant : item)),
      );
      onTenantUpdated?.(res.tenant);
      onMutated?.();
      setNoticeTone('emerald');
      setNotice(
        `Default structure synced for '${res.tenant.name}' (${res.tenant.code}): +${res.orgUnitsCreated} org units (${res.orgUnitsExisting} existing), +${res.rolesCreated} roles (${res.rolesExisting} existing), +${res.categoriesCreated} notesheet categories (${res.categoriesExisting} existing).`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to seed default university structure',
      );
    } finally {
      setSeedingId(null);
    }
  };

  const handleOpenResetPassword = (u: SuperAdminTenantUserItem) => {
    setResetTargetUser(u);
    setResetPasswordValue('');
    setShowResetPassword(true);
    setResetError(null);
    setResetSuccess(null);
  };

  const handleGeneratePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$';
    let out = '';
    for (let i = 0; i < 12; i += 1) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    setResetPasswordValue(out);
    setShowResetPassword(true);
    setResetError(null);
  };

  const handleSubmitResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!usersModalTenant || !resetTargetUser) return;
    if (resetPasswordValue.trim().length < 8) {
      setResetError('New password must contain at least 8 non-space characters.');
      return;
    }

    setResetSaving(true);
    setResetError(null);
    setResetSuccess(null);
    try {
      const res = await adminApi.resetTenantUserPassword(
        usersModalTenant.id,
        resetTargetUser.id,
        resetPasswordValue,
      );
      setResetSuccess(res.message);
      setDirectoryCredentials([res.credential]);
      setResetTargetUser(null);
      setResetPasswordValue('');
    } catch (err) {
      setResetError(
        err instanceof Error ? err.message : 'Unable to reset user password',
      );
    } finally {
      setResetSaving(false);
    }
  };

  const handleBillingTenantUpdated = useCallback(
    (updated: SuperAdminTenantItem) => {
      setTenants((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      onTenantUpdated?.(updated);
    },
    [onTenantUpdated],
  );

  const openStatusConfirmation = (tenantItem: SuperAdminTenantItem) => {
    setStatusConfirmTenant(tenantItem);
    setStatusNextActive(!tenantItem.isActive);
    setStatusError(null);
  };

  const handleConfirmStatusToggle = async () => {
    if (!statusConfirmTenant) return;
    setStatusSaving(true);
    setStatusError(null);
    setError(null);
    setNotice(null);
    try {
      const updated = await adminApi.updateTenantStatus(
        statusConfirmTenant.id,
        statusNextActive,
      );
      setTenants((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      onTenantUpdated?.(updated);
      if (activeTenant && activeTenant.id === updated.id) {
        await refreshTenant();
      }
      onMutated?.();
      setNoticeTone(updated.isActive ? 'emerald' : 'amber');
      setNotice(
        updated.isActive
          ? `Activated '${updated.name}' (${updated.slug}). Portal logins and API access are live.`
          : `Suspended '${updated.name}' (${updated.slug}). User logins and portal access are paused while data remains preserved.`,
      );
      setStatusConfirmTenant(null);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to update university portal status';
      setStatusError(msg);
      setError(msg);
    } finally {
      setStatusSaving(false);
    }
  };

  const filteredDirectoryUsers = useMemo(() => {
    const list = usersResponse?.users ?? [];
    const term = userSearch.trim().toLowerCase();
    if (!term) return list;
    return list.filter((u) => {
      const orgText = [
        u.institute?.code,
        u.institute?.name,
        u.department?.code,
        u.department?.name,
        u.office?.code,
        u.office?.name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return (
        u.fullName.toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term) ||
        (u.employeeCode ?? '').toLowerCase().includes(term) ||
        (u.enrollmentNo ?? '').toLowerCase().includes(term) ||
        (u.role?.name ?? '').toLowerCase().includes(term) ||
        (u.role?.code ?? '').toLowerCase().includes(term) ||
        orgText.includes(term)
      );
    });
  }, [usersResponse, userSearch]);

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
        Number(form.annualAmount || 0) > 0 &&
        form.paymentStatus === 'PAID' &&
        form.planName === 'TRIAL'
      ) {
        setFormError(
          'Cannot create a PAID invoice on the TRIAL plan. Select STARTER, PRO, or ENTERPRISE.',
        );
        return;
      }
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
          defaultDepartmentCode:
            form.defaultDepartmentCode.trim().toUpperCase() || null,
          allowSelfPasswordChange: form.allowSelfPasswordChange,
          seedStandardStructure: form.seedStandardStructure,
          planName: form.planName,
          maxUsers: Math.max(1, Number(form.maxUsers || 100)),
          billingCycle: form.billingCycle,
          annualAmount: Math.max(0, Number(form.annualAmount || 0)),
          subscriptionStartDate: form.subscriptionStartDate || null,
          subscriptionEndDate: form.subscriptionEndDate || null,
          paymentStatus: form.paymentStatus,
          autoSuspendOnExpiry: form.autoSuspendOnExpiry,
        });
        if (created.adminCredential && created.onboardingSummary) {
          setOnboardingResult({
            slug: created.slug,
            credential: created.adminCredential,
            summary: created.onboardingSummary,
          });
          setPanelCredentials([]);
        } else if (created.adminCredential) {
          setPanelCredentials([created.adminCredential]);
          setOnboardingResult(null);
        }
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
          allowSelfPasswordChange: form.allowSelfPasswordChange,
          planName: form.planName,
          maxUsers: Math.max(1, Number(form.maxUsers || 100)),
          billingCycle: form.billingCycle,
          annualAmount: Math.max(0, Number(form.annualAmount || 0)),
          subscriptionStartDate: form.subscriptionStartDate || null,
          subscriptionEndDate: form.subscriptionEndDate || null,
          paymentStatus: form.paymentStatus,
          autoSuspendOnExpiry: form.autoSuspendOnExpiry,
          isActive: form.isActive,
        });
        setTenants((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );
        onTenantUpdated?.(updated);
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

      {impersonationFallbackUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-fuchsia-200 bg-fuchsia-50 px-3 py-2 text-xs text-fuchsia-950">
          <span>
            Popup blocked by browser. Click to open your scoped University Admin session:
          </span>
          <a
            href={impersonationFallbackUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded bg-fuchsia-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-fuchsia-800"
          >
            <LogIn className="h-3 w-3" />
            Open Admin Session
          </a>
        </div>
      )}

      {onboardingResult && (
        <div className="space-y-2 rounded-lg border border-emerald-300 bg-emerald-50/90 p-3 text-xs text-emerald-950 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 font-bold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                University Onboarded — {onboardingResult.credential.university}
              </p>
              <p className="text-[11px] text-emerald-900">
                Admin Login:{' '}
                <strong className="font-mono">
                  {onboardingResult.credential.email}
                </strong>{' '}
                &middot; Temp Password:{' '}
                <code className="rounded border border-emerald-300 bg-white px-1.5 py-0.5 font-mono font-bold text-slate-900 select-all">
                  {onboardingResult.credential.temporaryPassword}
                </code>
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10.5px] text-emerald-900">
                <span className="rounded border border-emerald-200 bg-white px-1.5 py-0.5 font-semibold">
                  Plan: {onboardingResult.summary.planName} (
                  {onboardingResult.summary.maxUsers} users)
                </span>
                <span className="rounded border border-emerald-200 bg-white px-1.5 py-0.5 font-semibold">
                  {onboardingResult.summary.seededOrgUnits.length} Org Units
                </span>
                <span className="rounded border border-emerald-200 bg-white px-1.5 py-0.5 font-semibold">
                  {onboardingResult.summary.seededRoles.length} Roles
                </span>
                <span className="rounded border border-emerald-200 bg-white px-1.5 py-0.5 font-semibold">
                  {onboardingResult.summary.seededCategories.length} Starter Categories
                </span>
                {onboardingResult.summary.initialInvoiceNumber && (
                  <span className="rounded border border-emerald-200 bg-white px-1.5 py-0.5 font-mono font-semibold">
                    {onboardingResult.summary.initialInvoiceNumber}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  downloadOnboardingCredentialsAndSetupCsv(
                    onboardingResult.credential,
                    onboardingResult.summary,
                    `${onboardingResult.slug}_onboarding_setup`,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white shadow-2xs transition hover:bg-emerald-800"
              >
                <Download className="h-3.5 w-3.5" />
                Download Credentials &amp; Setup CSV
              </button>
              <button
                type="button"
                onClick={() => setOnboardingResult(null)}
                className="rounded border border-emerald-300 bg-white px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      <CredentialsReadyBanner
        credentials={panelCredentials}
        filenamePrefix="university_admin_credentials"
        onDismiss={() => setPanelCredentials([])}
      />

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
            const planName = t.planName ?? 'TRIAL';
            const paymentStatus = t.paymentStatus ?? 'TRIAL';
            const billingCycle = t.billingCycle ?? 'ANNUAL';
            const annualAmount = Number.isFinite(Number(t.annualAmount))
              ? Number(t.annualAmount)
              : 0;
            const parsedMaxUsers = Number(t.maxUsers);
            const quotaMax =
              Number.isFinite(parsedMaxUsers) && parsedMaxUsers > 0
                ? parsedMaxUsers
                : 100;
            const quotaUsed = Number(t.stats?.usersCount ?? 0) || 0;
            const quotaPct = Math.min(100, Math.round((quotaUsed / quotaMax) * 100));
            const needsTemplateSeed =
              (t.stats?.departmentsCount ?? 0) < 6 ||
              (t.stats?.categoriesCount ?? 0) === 0;
            const daysUntilExpiry =
              typeof t.daysUntilExpiry === 'number' &&
              Number.isFinite(t.daysUntilExpiry)
                ? t.daysUntilExpiry
                : null;
            const expiryBadge = t.isExpired
              ? {
                  text:
                    daysUntilExpiry !== null
                      ? `Expired ${Math.abs(daysUntilExpiry)}d ago`
                      : 'Expired',
                  cls: 'border-rose-200 bg-rose-50 text-rose-700',
                }
              : t.isExpiringSoon
                ? {
                    text:
                      daysUntilExpiry !== null
                        ? `Expiring Soon (${daysUntilExpiry}d)`
                        : 'Expiring Soon',
                    cls: 'border-amber-200 bg-amber-50 text-amber-800',
                  }
                : daysUntilExpiry !== null
                  ? {
                      text: `Renews in ${daysUntilExpiry}d`,
                      cls: 'border-slate-200 bg-slate-50 text-slate-600',
                    }
                  : {
                      text: 'No Expiry',
                      cls: 'border-slate-200 bg-slate-50 text-slate-600',
                    };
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
                          {t.isActive ? 'Active' : 'Suspended'}
                        </Badge>
                        <Badge
                          tone={getPlanBadgeTone(planName)}
                          size="xs"
                          rounded="md"
                        >
                          {planName}
                        </Badge>
                        <Badge
                          tone={getPaymentBadgeTone(paymentStatus)}
                          size="xs"
                          rounded="md"
                        >
                          {paymentStatus}
                        </Badge>
                        {expiryBadge && (
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${expiryBadge.cls}`}
                          >
                            <CalendarClock className="h-2.5 w-2.5" />
                            {expiryBadge.text}
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={togglingPolicyId === t.id}
                          onClick={() => void handleToggleSelfPasswordPolicy(t)}
                          title="Click to toggle whether users in this university can change their own password"
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                            (t.allowSelfPasswordChange ?? true)
                              ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                        >
                          <Lock className="h-2.5 w-2.5" />
                          {(t.allowSelfPasswordChange ?? true)
                            ? 'Self PW: On'
                            : 'Self PW: Off'}
                        </button>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Subdomain:{' '}
                        <span className="font-mono font-semibold text-violet-700">
                          {t.slug}
                        </span>{' '}
                        &middot; Code:{' '}
                        <strong className="text-slate-700">{t.code}</strong>
                        {annualAmount > 0 && (
                          <>
                            {' '}
                            &middot; ₹
                            {annualAmount.toLocaleString('en-IN')} /{' '}
                            {billingCycle.toLowerCase()}
                          </>
                        )}
                      </p>
                      {t.tagline && (
                        <p className="mt-0.5 truncate text-[10.5px] text-slate-500">
                          {t.tagline}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={
                        statusSaving && statusConfirmTenant?.id === t.id
                      }
                      onClick={() => openStatusConfirmation(t)}
                      title={
                        t.isActive
                          ? `Suspend ${t.name} portal`
                          : `Activate ${t.name} portal`
                      }
                      className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                        t.isActive
                          ? 'border-amber-200 bg-amber-50/80 text-amber-800 hover:border-amber-300 hover:bg-amber-100/80'
                          : 'border-emerald-200 bg-emerald-50/80 text-emerald-800 hover:border-emerald-300 hover:bg-emerald-100/80'
                      }`}
                    >
                      {statusSaving && statusConfirmTenant?.id === t.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : t.isActive ? (
                        <PauseCircle className="h-3 w-3" />
                      ) : (
                        <PlayCircle className="h-3 w-3" />
                      )}
                      {t.isActive ? 'Suspend' : 'Activate'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(t)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-fuchsia-200 hover:bg-fuchsia-50/60 hover:text-fuchsia-800"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10.5px] text-slate-600 tabular-nums">
                    <button
                      type="button"
                      onClick={() => void openUsersDirectory(t)}
                      className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-violet-800"
                      title={`View ${quotaUsed} / ${quotaMax} users in ${t.name}`}
                    >
                      <Users className="h-3 w-3 text-violet-600" />
                      {quotaUsed} / {quotaMax} Users ({quotaPct}%)
                    </button>
                    <div className="flex items-center gap-2.5 text-slate-500">
                      <span>
                        <strong className="text-slate-700">
                          {t.stats.departmentsCount}
                        </strong>{' '}
                        Org Units
                      </span>
                      <span>
                        <strong className="text-slate-700">
                          {t.stats.categoriesCount ?? 0}
                        </strong>{' '}
                        Categories
                      </span>
                      <span>
                        <strong className="text-slate-700">
                          {t.stats.notesheetsCount}
                        </strong>{' '}
                        Notesheets
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        quotaPct >= 95
                          ? 'bg-rose-500'
                          : quotaPct >= 80
                            ? 'bg-amber-500'
                            : 'bg-violet-600'
                      }`}
                      style={{ width: `${quotaPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBillingModalTenant(t)}
                      className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50/70 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800 transition hover:bg-emerald-100"
                    >
                      <CreditCard className="h-3 w-3" />
                      Billing &amp; Plan
                    </button>

                    <button
                      type="button"
                      disabled={seedingId === t.id}
                      onClick={() => void handleSeedStructure(t)}
                      title="Idempotently seed standard University Roles, 6 Org Units, and 4 Starter Notesheet Categories"
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] font-semibold transition disabled:opacity-50 ${
                        needsTemplateSeed
                          ? 'border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {seedingId === t.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Layers className="h-3 w-3" />
                      )}
                      {seedingId === t.id ? 'Seeding...' : 'Seed Default Structure'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!t.isActive || impersonatingId === t.id}
                      onClick={() => void handleLoginAsAdmin(t)}
                      title={
                        !t.isActive
                          ? 'Activate this university portal before impersonating'
                          : `Open ${t.slug}.erp.jaymurlidhargroup.co.in as University Admin`
                      }
                      className="inline-flex items-center gap-1 rounded border border-fuchsia-300 bg-fuchsia-50 px-2 py-0.5 text-[10.5px] font-semibold text-fuchsia-900 transition hover:bg-fuchsia-100 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {impersonatingId === t.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <LogIn className="h-3 w-3" />
                      )}
                      {impersonatingId === t.id ? 'Opening...' : 'Login as Admin'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void openUsersDirectory(t)}
                      className="inline-flex items-center gap-1 rounded border border-violet-200 bg-violet-50/60 px-2 py-0.5 text-[10.5px] font-semibold text-violet-800 transition hover:border-violet-300 hover:bg-violet-100/70"
                    >
                      <Users className="h-3 w-3" />
                      Directory
                    </button>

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
              <div className="flex flex-wrap items-end gap-4 pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, isActive: e.target.checked }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span>Portal Active</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.allowSelfPasswordChange}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        allowSelfPasswordChange: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span>Allow Users Self-Password Change</span>
                </label>
              </div>
            )}

            {form.mode === 'create' && (
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.allowSelfPasswordChange}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        allowSelfPasswordChange: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span>Allow Users Self-Password Change</span>
                </label>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50/70 p-2.5">
            <p className="text-[10.5px] font-bold tracking-wider text-slate-700 uppercase">
              SaaS Subscription Plan &amp; User Quota
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Plan Tier
                </label>
                <select
                  value={form.planName}
                  onChange={(e) => {
                    const nextPlan = e.target.value as SubscriptionPlan;
                    setForm((p) => ({
                      ...p,
                      planName: nextPlan,
                      maxUsers: PLAN_QUOTA_DEFAULTS[nextPlan],
                      paymentStatus:
                        nextPlan === 'TRIAL' ? 'TRIAL' : p.paymentStatus === 'TRIAL' ? 'DUE' : p.paymentStatus,
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="TRIAL">TRIAL (100)</option>
                  <option value="STARTER">STARTER (250)</option>
                  <option value="PRO">PRO (500)</option>
                  <option value="ENTERPRISE">ENTERPRISE (1000)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Max Users Quota
                </label>
                <input
                  type="number"
                  min="1"
                  value={form.maxUsers}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, maxUsers: e.target.value }))
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Billing Cycle
                </label>
                <select
                  value={form.billingCycle}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      billingCycle: e.target.value as BillingCycle,
                    }))
                  }
                  className={INPUT_CLASS}
                >
                  <option value="MONTHLY">MONTHLY</option>
                  <option value="ANNUAL">ANNUAL</option>
                  <option value="CUSTOM">CUSTOM</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Amount (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.annualAmount}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, annualAmount: e.target.value }))
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Start Date
                </label>
                <input
                  type="date"
                  value={form.subscriptionStartDate}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      subscriptionStartDate: e.target.value,
                    }))
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  End / Renewal Date
                </label>
                <input
                  type="date"
                  value={form.subscriptionEndDate}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      subscriptionEndDate: e.target.value,
                    }))
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                  Payment Status
                </label>
                <select
                  value={form.paymentStatus}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      paymentStatus: e.target.value as SubscriptionPaymentStatus,
                    }))
                  }
                  className={INPUT_CLASS}
                >
                  <option value="TRIAL">TRIAL</option>
                  <option value="PAID">PAID</option>
                  <option value="DUE">DUE</option>
                  <option value="OVERDUE">OVERDUE</option>
                </select>
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.autoSuspendOnExpiry}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        autoSuspendOnExpiry: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span>Auto-suspend on expiry</span>
                </label>
              </div>
            </div>
          </div>

          {form.mode === 'create' && (
            <div className="space-y-2 rounded-md border border-blue-200 bg-blue-50/40 p-2.5">
              <label className="flex items-start gap-2 text-xs font-semibold text-slate-900">
                <input
                  type="checkbox"
                  checked={form.seedStandardStructure}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      seedStandardStructure: e.target.checked,
                    }))
                  }
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  Seed Standard University Structure (Recommended)
                  <span className="mt-0.5 block text-[11px] font-normal text-slate-600">
                    Seeds 6 Org Units (General Administration, Registrar Office, Accounts &amp; Finance, Academic Affairs, Examination Cell, IT &amp; ERP Cell), standard Roles (ADMIN, PRESIDENT, VICE_PRESIDENT, RO_OFFICE, HOI, HOD, ACCOUNTS, FACULTY, STUDENT), and 4 starter Notesheet Categories.
                  </span>
                </span>
              </label>
            </div>
          )}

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

      <Modal
        open={Boolean(usersModalTenant)}
        onClose={() => !resetSaving && setUsersModalTenant(null)}
        title={
          usersModalTenant
            ? `Users Directory — ${usersModalTenant.code}`
            : 'Users Directory'
        }
        subtitle={
          usersModalTenant
            ? `${usersModalTenant.name} · ${
                usersResponse
                  ? `${usersResponse.totalCount} total users (${usersResponse.activeCount} active)`
                  : `${usersModalTenant.stats.usersCount} registered users`
              }`
            : undefined
        }
        maxWidthClass="max-w-4xl"
        footer={
          <button
            type="button"
            disabled={resetSaving}
            onClick={() => setUsersModalTenant(null)}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Close
          </button>
        }
      >
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDirectoryMode('list')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  directoryMode === 'list'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Directory ({usersResponse?.totalCount ?? 0})
              </button>
              <button
                type="button"
                onClick={() => {
                  setDirectoryMode('create');
                  setCreateTenantUserError(null);
                }}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  directoryMode === 'create'
                    ? 'bg-blue-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add User
              </button>
              <button
                type="button"
                onClick={() => {
                  setDirectoryMode('bulk');
                  setBulkError(null);
                }}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  directoryMode === 'bulk'
                    ? 'bg-fuchsia-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Bulk Import / Create
              </button>
            </div>
          </div>

          <CredentialsReadyBanner
            credentials={directoryCredentials}
            filenamePrefix={`${usersModalTenant?.slug ?? 'tenant'}_credentials`}
            onDismiss={() => setDirectoryCredentials([])}
          />

          {usersModalTenant &&
            usersResponse &&
            usersModalTenant.maxUsers > 0 &&
            usersResponse.totalCount >= usersModalTenant.maxUsers && (
              <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                User quota limit reached ({usersResponse.totalCount} /{' '}
                {usersModalTenant.maxUsers} users on {usersModalTenant.planName}{' '}
                plan). Increase seat quota in <strong>Billing &amp; Plan</strong>{' '}
                before adding more users.
              </div>
            )}

          {resetSuccess && (
            <div className="flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>{resetSuccess}</span>
            </div>
          )}

          {directoryMode === 'create' && (
            <form
              onSubmit={(e) => void handleCreateTenantUser(e)}
              className="space-y-2.5 rounded-lg border border-blue-200 bg-blue-50/40 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <UserPlus className="h-3.5 w-3.5 text-blue-700" />
                  Create User in {usersModalTenant?.code}
                </p>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={createUserForm.autoGeneratePassword}
                    onChange={(e) =>
                      setCreateUserForm((p) => ({
                        ...p,
                        autoGeneratePassword: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300"
                  />
                  <Sparkles className="h-3 w-3 text-blue-600" />
                  Auto-generate strong temporary password
                </label>
              </div>

              {createTenantUserError && (
                <div className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700">
                  {createTenantUserError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={createUserForm.fullName}
                    onChange={(e) =>
                      setCreateUserForm((p) => ({ ...p, fullName: e.target.value }))
                    }
                    placeholder="e.g. Prof. Meera Shah"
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
                    value={createUserForm.email}
                    onChange={(e) =>
                      setCreateUserForm((p) => ({
                        ...p,
                        email: e.target.value.toLowerCase(),
                      }))
                    }
                    placeholder="user@university.edu.in"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Role *
                  </label>
                  <select
                    required
                    value={createUserForm.roleId}
                    onChange={(e) =>
                      setCreateUserForm((p) => ({ ...p, roleId: e.target.value }))
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="">Select Role...</option>
                    {rolesAndUnits?.roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Org Unit / Department
                  </label>
                  <select
                    value={createUserForm.departmentId}
                    onChange={(e) =>
                      setCreateUserForm((p) => ({
                        ...p,
                        departmentId: e.target.value,
                      }))
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="">University-wide / None</option>
                    {rolesAndUnits?.orgUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        [{u.type}] {u.code} — {u.name}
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
                    value={createUserForm.employeeCode}
                    onChange={(e) =>
                      setCreateUserForm((p) => ({
                        ...p,
                        employeeCode: e.target.value,
                      }))
                    }
                    placeholder="Optional"
                    className={INPUT_CLASS}
                  />
                </div>
                {!createUserForm.autoGeneratePassword && (
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      Temporary Password *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={8}
                      value={createUserForm.password}
                      onChange={(e) =>
                        setCreateUserForm((p) => ({
                          ...p,
                          password: e.target.value,
                        }))
                      }
                      placeholder="Minimum 8 chars"
                      className={`${INPUT_CLASS} font-mono`}
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDirectoryMode('list')}
                  className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingTenantUser}
                  className="inline-flex items-center gap-1 rounded bg-blue-700 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {creatingTenantUser && (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  )}
                  {creatingTenantUser ? 'Creating...' : 'Create User'}
                </button>
              </div>
            </form>
          )}

          {directoryMode === 'bulk' && (
            <div className="space-y-2.5 rounded-lg border border-fuchsia-200 bg-fuchsia-50/30 p-3">
              <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <FileSpreadsheet className="h-3.5 w-3.5 text-fuchsia-700" />
                Bulk Create / Import Users for {usersModalTenant?.code}
              </p>
              <p className="text-[11px] text-slate-600">
                Passwords left blank are automatically generated using a cryptographically strong 12-character temporary password and available immediately for CSV download.
              </p>

              {bulkError && (
                <div className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700">
                  {bulkError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Option A: Upload CSV File
                  </label>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) =>
                      setBulkCsvFile(e.target.files?.[0] ?? null)
                    }
                    className="block w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700"
                  />
                  <p className="mt-1 text-[10.5px] text-slate-500">
                    Headers: <code className="font-mono">full_name, email, role_code, department_code, employee_code, password</code>
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Option B: Paste Lines (Name, Email, RoleCode, DeptCode)
                  </label>
                  <textarea
                    rows={3}
                    value={bulkQuickText}
                    onChange={(e) => setBulkQuickText(e.target.value)}
                    placeholder="Dr. A. Patel, a.patel@uni.edu.in, FACULTY, CSE&#10;Prof. R. Shah, r.shah@uni.edu.in, HOD, CSE"
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>
              </div>

              {bulkResult && (
                <div className="rounded border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-700">
                  Created <strong>{bulkResult.createdCount}</strong> &middot; Skipped{' '}
                  <strong>{bulkResult.skippedCount}</strong> &middot; Errors{' '}
                  <strong>{bulkResult.errorCount}</strong>
                  {bulkResult.errors.length > 0 && (
                    <ul className="mt-1 list-disc pl-4 text-rose-700">
                      {bulkResult.errors.slice(0, 5).map((err, i) => (
                        <li key={i}>
                          Row {err.rowNumber} ({err.email}): {err.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDirectoryMode('list')}
                  className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Close Panel
                </button>
                <button
                  type="button"
                  disabled={bulkSubmitting}
                  onClick={() => void handleBulkTenantUsers()}
                  className="inline-flex items-center gap-1 rounded bg-fuchsia-700 px-3 py-1 text-xs font-semibold text-white hover:bg-fuchsia-800 disabled:opacity-50"
                >
                  {bulkSubmitting && (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  )}
                  {bulkSubmitting ? 'Creating Users...' : 'Create Bulk Users'}
                </button>
              </div>
            </div>
          )}

          {resetTargetUser && (
            <form
              onSubmit={(e) => void handleSubmitResetPassword(e)}
              className="rounded-lg border border-violet-200 bg-violet-50/50 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <KeyRound className="h-3.5 w-3.5 text-violet-700" />
                    Reset Password for {resetTargetUser.fullName}
                  </p>
                  <p className="truncate text-[11px] text-slate-600">
                    {resetTargetUser.email} &middot;{' '}
                    {resetTargetUser.role?.name ?? 'User'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGeneratePassword}
                  className="rounded border border-violet-200 bg-white px-2 py-1 text-[11px] font-semibold text-violet-800 hover:bg-violet-50"
                >
                  Generate Strong Password
                </button>
              </div>

              {resetError && (
                <div className="mt-2 rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700">
                  {resetError}
                </div>
              )}

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    value={resetPasswordValue}
                    onChange={(e) => setResetPasswordValue(e.target.value)}
                    placeholder="Enter new password (min 8 characters)"
                    className={`${INPUT_CLASS} pr-8 font-mono`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-2 flex items-center text-slate-400 hover:text-slate-600"
                    title={showResetPassword ? 'Hide password' : 'Show password'}
                  >
                    {showResetPassword ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={resetSaving}
                  onClick={() => {
                    setResetTargetUser(null);
                    setResetPasswordValue('');
                    setResetError(null);
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetSaving}
                  className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {resetSaving && <Loader2 className="h-3 w-3 animate-spin" />}
                  {resetSaving ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name, email, role, code, or org unit..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pr-2.5 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15 focus:outline-none"
              />
            </div>

            {usersResponse && (
              <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 tabular-nums">
                <span className="rounded border border-slate-200 bg-slate-50 px-2 py-1">
                  Showing {filteredDirectoryUsers.length} / {usersResponse.totalCount}
                </span>
              </div>
            )}
          </div>

          {usersError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {usersError}
            </div>
          )}

          {usersLoading ? (
            <div className="flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50/50 py-10 text-xs text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-fuchsia-600" />
              Loading university users...
            </div>
          ) : filteredDirectoryUsers.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50/40 py-8 text-center text-xs text-slate-500">
              {usersResponse?.totalCount === 0
                ? 'No users found in this university workspace.'
                : 'No users match your search query.'}
            </div>
          ) : (
            <div className="max-h-[48vh] overflow-auto rounded-lg border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-[10.5px] font-bold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">User</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">Org Unit / Department</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredDirectoryUsers.map((u) => {
                    const orgParts = [
                      u.institute?.code ?? u.institute?.name,
                      u.department?.name ?? u.department?.code,
                      u.office?.name ?? u.office?.code,
                    ].filter(Boolean);
                    const idTag = u.employeeCode || u.enrollmentNo;
                    const isSuperAdminRow = u.role?.code === 'SUPER_ADMIN';
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-900">
                            {u.fullName}
                            {idTag && (
                              <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                                {idTag}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {u.email}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <Badge tone="purple" size="xs" rounded="md">
                            {u.role?.name ?? 'User'}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-600">
                          {orgParts.length > 0 ? orgParts.join(' · ') : '—'}
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            tone={u.isActive ? 'emerald' : 'rose'}
                            size="xs"
                            rounded="md"
                          >
                            {u.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            disabled={isSuperAdminRow}
                            onClick={() => handleOpenResetPassword(u)}
                            title={
                              isSuperAdminRow
                                ? 'Platform Super Admin password cannot be reset here'
                                : `Reset password for ${u.fullName}`
                            }
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <KeyRound className="h-3 w-3" />
                            Reset Password
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(statusConfirmTenant)}
        onClose={() => !statusSaving && setStatusConfirmTenant(null)}
        title={
          statusNextActive
            ? 'Activate University Portal'
            : 'Suspend University Portal'
        }
        subtitle={
          statusConfirmTenant
            ? `${statusConfirmTenant.name} (${statusConfirmTenant.slug}.erp.jaymurlidhargroup.co.in)`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={statusSaving}
              onClick={() => setStatusConfirmTenant(null)}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={statusSaving}
              onClick={() => void handleConfirmStatusToggle()}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60 ${
                statusNextActive
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {statusSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {statusSaving
                ? statusNextActive
                  ? 'Activating...'
                  : 'Suspending...'
                : statusNextActive
                  ? 'Confirm Activate'
                  : 'Confirm Suspend'}
            </button>
          </>
        }
      >
        <div className="space-y-2.5 text-xs text-slate-700">
          <div
            className={`flex items-start gap-2 rounded-lg border p-3 ${
              statusNextActive
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">
                {statusNextActive
                  ? 'Restore live university portal access?'
                  : 'Pause portal logins and API access?'}
              </p>
              <p className="text-[11px] leading-relaxed opacity-90">
                {statusNextActive
                  ? 'Users belonging to this university will immediately be able to sign in and access their workspace again.'
                  : 'All users under this university will be blocked from signing in or calling tenant APIs with a suspended-portal notice. Existing users, notesheets, and logs remain safely preserved in the database.'}
              </p>
            </div>
          </div>

          {statusError && (
            <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {statusError}
            </div>
          )}
        </div>
      </Modal>

      <TenantBillingModal
        tenant={billingModalTenant}
        onClose={() => setBillingModalTenant(null)}
        onTenantUpdated={handleBillingTenantUpdated}
      />
    </div>
  );
}
