import { clearQueryCache } from '../utils/query-cache';
import { getActiveTenantSlug } from '../utils/tenant';

function resolveApiBaseUrl(): string {
  const raw = (
    (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
    (import.meta.env.VITE_API_URL as string | undefined) ??
    (import.meta.env.VITE_BACKEND_URL as string | undefined)
  )?.trim();
  if (raw) {
    return raw.replace(/\/+$/, '');
  }
  if (import.meta.env.DEV) {
    return '/api';
  }
  const msg =
    'Configuration error: VITE_API_BASE_URL is missing in the production build. Set VITE_API_BASE_URL in Vercel Environment Variables and redeploy without build cache.';
  console.error(`[api-client] ${msg}`);
  return '';
}

const API_BASE_URL = resolveApiBaseUrl();
export const TOKEN_STORAGE_KEY = 'erp_access_token';

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function subscribeUnauthorizedSession(
  listener: UnauthorizedListener,
): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export function notifyUnauthorizedSession(path?: string): void {
  const normalized = (path ?? '').toLowerCase();
  if (
    normalized.startsWith('/auth/login') ||
    normalized.startsWith('/notesheets/verify') ||
    normalized.startsWith('/tenants/resolve')
  ) {
    return;
  }
  setStoredToken(null);
  unauthorizedListeners.forEach((listener) => listener());
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  clearQueryCache();
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function clearClientAuthStorage(): void {
  clearQueryCache();
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  try {
    sessionStorage.clear();
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

export function getTokenExpiryMs(token: string | null): number | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    const payload = JSON.parse(json) as { exp?: unknown };
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
      return null;
    }
    return payload.exp * 1000;
  } catch {
    return null;
  }
}

export function isJwtExpiredOrMalformed(token: string | null): boolean {
  const expiryMs = getTokenExpiryMs(token);
  if (expiryMs === null) return true;
  return Date.now() >= expiryMs;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  retries?: number;
  retryDelayMs?: number;
  attemptTimeoutMs?: number;
  slowThresholdMs?: number;
  onSlowRequest?: () => void;
  onRetrying?: (attempt: number, maxRetries: number) => void;
}

const TRANSIENT_COLD_START_STATUSES = new Set([502, 503, 504]);

export function buildApiUrl(
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>,
): string {
  if (!API_BASE_URL) {
    throw new ApiError(
      'API base URL is not configured (VITE_API_BASE_URL missing in production build).',
      0,
    );
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const full = `${API_BASE_URL}${normalizedPath}`;
  if (!query) return full;

  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(query)) {
    if (val !== undefined && val !== null && val !== '') {
      params.set(key, String(val));
    }
  }
  const qs = params.toString();
  return qs ? `${full}?${qs}` : full;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = {
    'X-Tenant-Slug': getActiveTenantSlug(),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (!isFormData && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const url = buildApiUrl(path, options.query);
  const maxRetries = Math.max(0, options.retries ?? 0);
  const retryDelayMs = options.retryDelayMs ?? 1500;
  const attemptTimeoutMs = options.attemptTimeoutMs ?? 15000;
  const slowThresholdMs = options.slowThresholdMs ?? 8000;

  let slowTimer: number | undefined;
  if (typeof window !== 'undefined' && options.onSlowRequest) {
    slowTimer = window.setTimeout(() => {
      options.onSlowRequest?.();
    }, slowThresholdMs);
  }

  try {
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const controller =
        typeof AbortController !== 'undefined' &&
        (maxRetries > 0 || options.attemptTimeoutMs !== undefined)
          ? new AbortController()
          : null;
      const timeoutHandle =
        controller && typeof window !== 'undefined'
          ? window.setTimeout(() => controller.abort(), attemptTimeoutMs)
          : undefined;

      let response: Response;
      try {
        response = await fetch(url, {
          method: options.method ?? 'GET',
          headers,
          body: isFormData
            ? (options.body as FormData)
            : options.body !== undefined
              ? JSON.stringify(options.body)
              : undefined,
          signal: controller?.signal,
        });
      } catch (networkErr) {
        if (timeoutHandle !== undefined && typeof window !== 'undefined') {
          window.clearTimeout(timeoutHandle);
        }
        if (attempt < maxRetries) {
          options.onRetrying?.(attempt + 1, maxRetries);
          await new Promise((resolve) =>
            setTimeout(resolve, retryDelayMs * (attempt + 1)),
          );
          continue;
        }
        throw networkErr instanceof Error && networkErr.name === 'AbortError'
          ? new ApiError(
              'Backend server took too long to respond. Please try again.',
              504,
            )
          : networkErr;
      }

      if (timeoutHandle !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(timeoutHandle);
      }

      if (
        !response.ok &&
        attempt < maxRetries &&
        TRANSIENT_COLD_START_STATUSES.has(response.status)
      ) {
        options.onRetrying?.(attempt + 1, maxRetries);
        await new Promise((resolve) =>
          setTimeout(resolve, retryDelayMs * (attempt + 1)),
        );
        continue;
      }

      if (!response.ok) {
        if (response.status === 401) {
          notifyUnauthorizedSession(path);
        }
        let message = `Request failed with status ${response.status}`;
        try {
          const errBody = (await response.json()) as {
            message?: string | string[];
          };
          if (Array.isArray(errBody.message)) {
            message = errBody.message.join(', ');
          } else if (errBody.message) {
            message = errBody.message;
          }
        } catch {
          // Ignore JSON parse error for non-JSON error responses.
        }
        throw new ApiError(message, response.status);
      }

      if (response.status === 204) {
        return undefined as T;
      }

      return (await response.json()) as T;
    }

    throw new ApiError('Request failed after retries', 504);
  } finally {
    if (slowTimer !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(slowTimer);
    }
  }
}
