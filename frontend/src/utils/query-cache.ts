import { getActiveTenantSlug } from './tenant';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface CachedFetchOptions {
  /** Persist static reference data in sessionStorage across reloads within the active session. */
  persistSession?: boolean;
}

const MAX_CACHE_ENTRIES = 100;
const SESSION_PREFIX = 'erp_ref_cache::';
const responseCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function buildScopedCacheKey(key: string): string {
  return `${getActiveTenantSlug()}::${key}`;
}

function readSessionEntry<T>(scopedKey: string): CacheEntry<T> | null {
  try {
    const raw = sessionStorage.getItem(`${SESSION_PREFIX}${scopedKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.expiresAt !== 'number') return null;
    if (parsed.expiresAt <= Date.now()) {
      sessionStorage.removeItem(`${SESSION_PREFIX}${scopedKey}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeSessionEntry<T>(scopedKey: string, entry: CacheEntry<T>): void {
  try {
    sessionStorage.setItem(
      `${SESSION_PREFIX}${scopedKey}`,
      JSON.stringify(entry),
    );
  } catch {
    // Ignore sessionStorage quota or restricted environment errors.
  }
}

function pruneCacheIfNeeded(): void {
  if (responseCache.size < MAX_CACHE_ENTRIES) return;
  const now = Date.now();
  for (const [k, entry] of responseCache.entries()) {
    if (entry.expiresAt <= now) {
      responseCache.delete(k);
    }
  }
  while (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (!oldestKey) break;
    responseCache.delete(oldestKey);
  }
}

export function cachedFetch<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  options: CachedFetchOptions = {},
): Promise<T> {
  const scopedKey = buildScopedCacheKey(key);
  const existing = responseCache.get(scopedKey) as CacheEntry<T> | undefined;
  if (existing && existing.expiresAt > Date.now()) {
    return Promise.resolve(existing.value);
  }

  if (options.persistSession) {
    const fromSession = readSessionEntry<T>(scopedKey);
    if (fromSession) {
      pruneCacheIfNeeded();
      responseCache.set(scopedKey, fromSession);
      return Promise.resolve(fromSession.value);
    }
  }

  const inflight = inFlightRequests.get(scopedKey) as Promise<T> | undefined;
  if (inflight) {
    return inflight;
  }

  const request = fetcher()
    .then((result) => {
      const entry: CacheEntry<T> = {
        value: result,
        expiresAt: Date.now() + ttlMs,
      };
      pruneCacheIfNeeded();
      responseCache.set(scopedKey, entry);
      if (options.persistSession) {
        writeSessionEntry(scopedKey, entry);
      }
      return result;
    })
    .finally(() => {
      inFlightRequests.delete(scopedKey);
    });

  inFlightRequests.set(scopedKey, request);
  return request;
}

export function invalidateQueryCache(prefixes: string | readonly string[]): void {
  const list = Array.isArray(prefixes) ? prefixes : [prefixes];
  const scopedPrefixes = list.map((prefix) => buildScopedCacheKey(prefix));

  for (const key of responseCache.keys()) {
    if (scopedPrefixes.some((prefix) => key.startsWith(prefix))) {
      responseCache.delete(key);
    }
  }
  for (const key of inFlightRequests.keys()) {
    if (scopedPrefixes.some((prefix) => key.startsWith(prefix))) {
      inFlightRequests.delete(key);
    }
  }

  try {
    const toRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const storageKey = sessionStorage.key(i);
      if (!storageKey || !storageKey.startsWith(SESSION_PREFIX)) continue;
      const cacheKey = storageKey.slice(SESSION_PREFIX.length);
      if (scopedPrefixes.some((prefix) => cacheKey.startsWith(prefix))) {
        toRemove.push(storageKey);
      }
    }
    toRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Ignore storage access errors.
  }
}

export function clearQueryCache(): void {
  responseCache.clear();
  inFlightRequests.clear();
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const storageKey = sessionStorage.key(i);
      if (storageKey && storageKey.startsWith(SESSION_PREFIX)) {
        toRemove.push(storageKey);
      }
    }
    toRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Ignore storage access errors.
  }
}
