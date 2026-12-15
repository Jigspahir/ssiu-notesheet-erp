import type { Request } from 'express';

export interface ResolvedSlugCandidate {
  slug: string;
  isExplicit: boolean;
}

const VALID_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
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

export const DEFAULT_TENANT_SLUG = 'ssiu';

export function normalizeTenantSlugInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeUniversityCodeInput(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
}

export function isValidTenantSlugFormat(slug: string): boolean {
  return VALID_SLUG_REGEX.test(slug);
}

export function isReservedTenantSlug(slug: string): boolean {
  return RESERVED_NON_TENANT_SUBDOMAINS.has(slug.trim().toLowerCase());
}

function stripPort(hostHeader: string): string {
  return hostHeader.split(',')[0].trim().split(':')[0].toLowerCase();
}

function extractHostFromUrl(urlValue: string | undefined): string | null {
  if (!urlValue || typeof urlValue !== 'string') return null;
  try {
    return new URL(urlValue).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function extractSubdomainFromHostname(hostname: string): string | null {
  if (!hostname) return null;
  const host = stripPort(hostname);
  if (
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)
  ) {
    return null;
  }

  if (PLATFORM_MULTI_LABEL_ROOTS.some((suffix) => host.endsWith(suffix))) {
    return null;
  }

  const parts = host.split('.').filter(Boolean);
  if (parts.length < 2) {
    return null;
  }

  // Support local dev multi-tenant subdomains such as parul.localhost
  if (parts.length >= 2 && parts[parts.length - 1] === 'localhost') {
    const candidate = parts[0];
    return RESERVED_NON_TENANT_SUBDOMAINS.has(candidate) ? null : candidate;
  }

  // Handle domains with two-part public suffixes like *.jaymurlidhargroup.co.in (4+ labels => subdomain)
  const lastTwo = parts.slice(-2).join('.');
  const minLabelsForSubdomain = TWO_PART_PUBLIC_SUFFIXES.has(lastTwo) ? 4 : 3;

  // Also check 3-label domains like parul.domain.in where the first label is NOT reserved,
  // while generic hosts like erp.jaymurlidhargroup.co.in use 'erp' which is reserved below.
  if (parts.length < minLabelsForSubdomain) {
    if (parts.length === 3 && !TWO_PART_PUBLIC_SUFFIXES.has(lastTwo)) {
      const candidate = parts[0];
      return RESERVED_NON_TENANT_SUBDOMAINS.has(candidate) ? null : candidate;
    }
    return null;
  }

  const candidate = parts[0];
  if (!candidate || RESERVED_NON_TENANT_SUBDOMAINS.has(candidate)) {
    return null;
  }
  return candidate;
}

export function resolveTenantSlugFromRequest(
  req: Request,
  explicitQuerySlug?: string,
): ResolvedSlugCandidate {
  if (explicitQuerySlug && explicitQuerySlug.trim()) {
    return {
      slug: explicitQuerySlug.trim().toLowerCase(),
      isExplicit: true,
    };
  }

  const headerRaw = req.headers['x-tenant-slug'];
  const headerVal = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;
  if (typeof headerVal === 'string' && headerVal.trim()) {
    return {
      slug: headerVal.trim().toLowerCase(),
      isExplicit: true,
    };
  }

  const originHost = extractHostFromUrl(
    typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
  );
  const originSub = originHost ? extractSubdomainFromHostname(originHost) : null;
  if (originSub) {
    return { slug: originSub, isExplicit: true };
  }

  const forwardedHostRaw = req.headers['x-forwarded-host'];
  const forwardedHost = Array.isArray(forwardedHostRaw)
    ? forwardedHostRaw[0]
    : forwardedHostRaw;
  const hostRaw = forwardedHost || req.headers.host || '';
  const hostSub = extractSubdomainFromHostname(String(hostRaw));
  if (hostSub) {
    return { slug: hostSub, isExplicit: true };
  }

  return { slug: DEFAULT_TENANT_SLUG, isExplicit: false };
}

function isAdminLabelHost(hostname: string | null): boolean {
  if (!hostname) return false;
  const host = stripPort(hostname);
  const parts = host.split('.').filter(Boolean);
  return parts.length >= 2 && parts[0] === 'admin';
}

export function isPlatformMasterAdminHostFromRequest(req: Request): boolean {
  const originHost = extractHostFromUrl(
    typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
  );
  if (isAdminLabelHost(originHost)) {
    return true;
  }

  const forwardedHostRaw = req.headers['x-forwarded-host'];
  const forwardedHost = Array.isArray(forwardedHostRaw)
    ? forwardedHostRaw[0]
    : forwardedHostRaw;
  const hostRaw = forwardedHost || req.headers.host || '';
  return isAdminLabelHost(String(hostRaw));
}
