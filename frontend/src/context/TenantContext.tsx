import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, apiRequest } from '../services/api-client';
import type { TenantBranding } from '../types/notesheet.types';
import {
  DEFAULT_TENANT_SLUG,
  getActiveTenantSlug,
  isPlatformMasterAdminHost,
} from '../utils/tenant';

interface TenantContextValue {
  tenant: TenantBranding | null;
  tenantSlug: string;
  isMasterAdminHost: boolean;
  loading: boolean;
  slowLoading: boolean;
  notFound: boolean;
  notFoundMessage: string | null;
  refreshTenant: () => Promise<void>;
}

const PLATFORM_MASTER_TENANT: TenantBranding = {
  id: 1,
  slug: 'jmg-platform',
  code: 'JMG',
  name: 'Jay Murlidhar Group',
  shortName: 'Jay Murlidhar Group',
  logoUrl: null,
  tagline: 'Master SaaS Platform Administration',
  isActive: true,
};

const FALLBACK_DEFAULT_TENANT: TenantBranding = {
  id: 1,
  slug: DEFAULT_TENANT_SLUG,
  code: 'SSIU',
  name: 'Swarrnim Startup & Innovation University',
  shortName: 'Swarrnim University',
  logoUrl: null,
  tagline: "India's First Startup University",
  isActive: true,
};

const TenantContext = createContext<TenantContextValue | undefined>(undefined);

export function TenantProvider({ children }: { children: ReactNode }) {
  const [tenantSlug] = useState<string>(() => getActiveTenantSlug());
  const [isMasterAdminHost] = useState<boolean>(() =>
    isPlatformMasterAdminHost(),
  );
  const [tenant, setTenant] = useState<TenantBranding | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [slowLoading, setSlowLoading] = useState<boolean>(false);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [notFoundMessage, setNotFoundMessage] = useState<string | null>(null);

  const loadTenant = useCallback(async () => {
    setLoading(true);
    setSlowLoading(false);
    if (isMasterAdminHost) {
      setTenant(PLATFORM_MASTER_TENANT);
      setNotFound(false);
      setNotFoundMessage(null);
      if (typeof document !== 'undefined') {
        document.title = 'Jay Murlidhar Group · Master SaaS Platform';
      }
      setLoading(false);
      return;
    }

    try {
      const resolved = await apiRequest<TenantBranding>('/tenants/resolve', {
        query: { slug: tenantSlug },
        retries: 2,
        slowThresholdMs: 8000,
        onSlowRequest: () => setSlowLoading(true),
        onRetrying: () => setSlowLoading(true),
      });
      if (!resolved.isActive) {
        setTenant(null);
        setNotFound(true);
        setNotFoundMessage(
          `University portal '${resolved.name}' (${resolved.slug}) is currently inactive.`,
        );
        return;
      }
      setTenant(resolved);
      setNotFound(false);
      setNotFoundMessage(null);
      if (typeof document !== 'undefined') {
        const displayName = resolved.shortName || resolved.name;
        document.title = `${displayName} · Official Notesheet ERP`;
      }
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.status === 403 || err.status === 404 || err.status === 400)
      ) {
        setTenant(null);
        setNotFound(true);
        setNotFoundMessage(err.message);
      } else if (tenantSlug === DEFAULT_TENANT_SLUG) {
        // Resilient fallback if backend is temporarily unreachable for root SSIU portal
        setTenant(FALLBACK_DEFAULT_TENANT);
        setNotFound(false);
        setNotFoundMessage(null);
      } else {
        setTenant(null);
        setNotFound(true);
        setNotFoundMessage(
          err instanceof Error
            ? err.message
            : 'Unable to resolve university portal.',
        );
      }
    } finally {
      setLoading(false);
      setSlowLoading(false);
    }
  }, [isMasterAdminHost, tenantSlug]);

  useEffect(() => {
    void loadTenant();
  }, [loadTenant]);

  const value = useMemo<TenantContextValue>(
    () => ({
      tenant,
      tenantSlug,
      isMasterAdminHost,
      loading,
      slowLoading,
      notFound,
      notFoundMessage,
      refreshTenant: loadTenant,
    }),
    [
      tenant,
      tenantSlug,
      isMasterAdminHost,
      loading,
      slowLoading,
      notFound,
      notFoundMessage,
      loadTenant,
    ],
  );

  return (
    <TenantContext.Provider value={value}>{children}</TenantContext.Provider>
  );
}

export function useTenant(): TenantContextValue {
  const ctx = useContext(TenantContext);
  if (!ctx) {
    throw new Error('useTenant must be used inside TenantProvider');
  }
  return ctx;
}
