export const DEFAULT_TENANT_SLUG = 'ssiu';

const RESERVED_NON_TENANT_SUBDOMAINS = new Set([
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

const PLATFORM_MULTI_LABEL_ROOTS = [
  '.vercel.app',
  '.onrender.com',
  '.netlify.app',
  '.pages.dev',
  '.ngrok-free.app',
];

const TWO_PART_PUBLIC_SUFFIXES = new Set([
  'co.in',
  'edu.in',
  'ac.in',
  'org.in',
  'gov.in',
  'net.in',
  'co.uk',
  'ac.uk',
  'com.au',
]);

export function extractTenantSlugFromHostname(hostname: string): string {
  const host = (hostname || '').trim().toLowerCase().split(':')[0];
  if (
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)
  ) {
    return DEFAULT_TENANT_SLUG;
  }

  if (PLATFORM_MULTI_LABEL_ROOTS.some((suffix) => host.endsWith(suffix))) {
    return DEFAULT_TENANT_SLUG;
  }

  const parts = host.split('.').filter(Boolean);
  if (parts.length < 2) {
    return DEFAULT_TENANT_SLUG;
  }

  // Support local dev subdomains like parul.localhost
  if (parts[parts.length - 1] === 'localhost') {
    const candidate = parts[0];
    return RESERVED_NON_TENANT_SUBDOMAINS.has(candidate)
      ? DEFAULT_TENANT_SLUG
      : candidate;
  }

  const lastTwo = parts.slice(-2).join('.');
  const minLabels = TWO_PART_PUBLIC_SUFFIXES.has(lastTwo) ? 4 : 3;

  if (parts.length < minLabels) {
    return DEFAULT_TENANT_SLUG;
  }

  const candidate = parts[0];
  if (!candidate || RESERVED_NON_TENANT_SUBDOMAINS.has(candidate)) {
    return DEFAULT_TENANT_SLUG;
  }

  return candidate;
}

export function getActiveTenantSlug(): string {
  if (typeof window === 'undefined') {
    return DEFAULT_TENANT_SLUG;
  }

  const hostname = window.location.hostname;
  const fromSubdomain = extractTenantSlugFromHostname(hostname);
  if (fromSubdomain !== DEFAULT_TENANT_SLUG) {
    return fromSubdomain;
  }

  // Allow optional ?tenant=<slug> previewing strictly on localhost / platform preview URLs
  const hostLower = hostname.toLowerCase();
  const isLocalOrPreview =
    hostLower === 'localhost' ||
    hostLower === '127.0.0.1' ||
    PLATFORM_MULTI_LABEL_ROOTS.some((s) => hostLower.endsWith(s));

  if (isLocalOrPreview) {
    try {
      const urlParam = new URLSearchParams(window.location.search)
        .get('tenant')
        ?.trim()
        .toLowerCase();
      if (urlParam) {
        return urlParam;
      }
    } catch {
      // Ignore invalid URLSearchParams
    }
  }

  return DEFAULT_TENANT_SLUG;
}

export function buildTenantPortalUrl(slug: string): string {
  const normalizedSlug = (slug || DEFAULT_TENANT_SLUG).trim().toLowerCase();
  if (typeof window === 'undefined') {
    return `https://${normalizedSlug}.erp.jaymurlidhargroup.co.in/login`;
  }
  const { protocol, hostname, port } = window.location;
  const hostLower = hostname.toLowerCase();

  if (
    hostLower === 'localhost' ||
    hostLower === '127.0.0.1' ||
    PLATFORM_MULTI_LABEL_ROOTS.some((s) => hostLower.endsWith(s))
  ) {
    return `${protocol}//${hostLower}${port ? `:${port}` : ''}/login?tenant=${encodeURIComponent(normalizedSlug)}`;
  }

  const parts = hostLower.split('.').filter(Boolean);
  const lastTwo = parts.slice(-2).join('.');
  const baseParts = TWO_PART_PUBLIC_SUFFIXES.has(lastTwo)
    ? parts.slice(-3)
    : parts.slice(-2);
  const erpIndex = parts.indexOf('erp');
  const portalBaseHost =
    erpIndex >= 0 ? parts.slice(erpIndex).join('.') : `erp.${baseParts.join('.')}`;

  return `${protocol}//${normalizedSlug}.${portalBaseHost}${port ? `:${port}` : ''}/login`;
}

export function buildTenantImpersonateUrl(slug: string, token: string): string {
  const loginUrl = buildTenantPortalUrl(slug);
  const baseUrl = loginUrl.replace(/\/login(\?|$)/, '/impersonate$1');
  return `${baseUrl}#token=${encodeURIComponent(token)}`;
}

export function isPlatformMasterAdminHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').trim().toLowerCase();
  const parts = host.split('.').filter(Boolean);
  return parts.length >= 2 && parts[0] === 'admin';
}
