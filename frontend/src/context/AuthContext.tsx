import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  apiRequest,
  clearClientAuthStorage,
  getStoredToken,
  getTokenExpiryMs,
  isJwtExpiredOrMalformed,
  setStoredToken,
  subscribeUnauthorizedSession,
  TOKEN_STORAGE_KEY,
} from '../services/api-client';
import type { AuthenticatedUser, TenantScope } from '../types/notesheet.types';

interface AuthContextValue {
  user: AuthenticatedUser | null;
  scope: TenantScope | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (
    emailOrEnrollment: string,
    password: string,
    universityCode?: string,
    hooks?: {
      onSlowRequest?: () => void;
      onRetrying?: (attempt: number, maxRetries: number) => void;
    },
  ) => Promise<AuthenticatedUser>;
  loginWithToken: (token: string) => Promise<AuthenticatedUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [scope, setScope] = useState<TenantScope | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const clearSessionState = useCallback((notice: string | null = null) => {
    clearClientAuthStorage();
    setUser(null);
    setScope(null);
    setSessionNotice(notice);
  }, []);

  const loadProfile = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setIsLoading(false);
      return;
    }

    if (isJwtExpiredOrMalformed(token)) {
      clearSessionState('Your session has expired. Please sign in again.');
      setIsLoading(false);
      return;
    }

    try {
      const res = await apiRequest<{
        user: AuthenticatedUser;
        scope: TenantScope;
      }>('/auth/me');
      setUser(res.user);
      setScope(res.scope);
      setSessionNotice(null);
    } catch {
      clearSessionState();
    } finally {
      setIsLoading(false);
    }
  }, [clearSessionState]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    const unsubscribe = subscribeUnauthorizedSession(() => {
      clearSessionState(
        'Your session has expired or is no longer authorized. Please sign in again.',
      );
    });

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === TOKEN_STORAGE_KEY && !event.newValue) {
        clearSessionState('Signed out in another browser tab.');
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const token = getStoredToken();
      if (user && isJwtExpiredOrMalformed(token)) {
        clearSessionState('Your session has expired. Please sign in again.');
      }
    };

    window.addEventListener('storage', handleStorageChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', handleStorageChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [clearSessionState, user]);

  useEffect(() => {
    if (!user) return;
    const expiryMs = getTokenExpiryMs(getStoredToken());
    if (expiryMs === null) {
      clearSessionState('Your session has expired. Please sign in again.');
      return;
    }

    const delayMs = expiryMs - Date.now();
    if (delayMs <= 0) {
      clearSessionState('Your session has expired. Please sign in again.');
      return;
    }

    // Clamp setTimeout below 32-bit signed max (~24.8 days) to prevent immediate wrap-around firing.
    const safeDelayMs = Math.min(delayMs, 2_147_483_000);
    const timer = window.setTimeout(() => {
      if (isJwtExpiredOrMalformed(getStoredToken())) {
        clearSessionState('Your session has expired. Please sign in again.');
      }
    }, safeDelayMs);

    return () => window.clearTimeout(timer);
  }, [clearSessionState, user]);

  const login = useCallback(
    async (
      emailOrEnrollment: string,
      password: string,
      universityCode?: string,
      hooks?: {
        onSlowRequest?: () => void;
        onRetrying?: (attempt: number, maxRetries: number) => void;
      },
    ): Promise<AuthenticatedUser> => {
      clearSessionState(null);
      const trimmed = emailOrEnrollment.trim();
      const res = await apiRequest<{
        accessToken: string;
        user: AuthenticatedUser;
        scope: TenantScope;
      }>('/auth/login', {
        method: 'POST',
        body: {
          email: trimmed,
          identifier: trimmed,
          password,
          universityCode,
        },
        retries: 2,
        slowThresholdMs: 8000,
        onSlowRequest: hooks?.onSlowRequest,
        onRetrying: hooks?.onRetrying,
      });

      setStoredToken(res.accessToken);
      setUser(res.user);
      setScope(res.scope);
      setSessionNotice(null);
      return res.user;
    },
    [clearSessionState],
  );

  const loginWithToken = useCallback(
    async (token: string): Promise<AuthenticatedUser> => {
      const trimmed = token.trim();
      if (!trimmed || isJwtExpiredOrMalformed(trimmed)) {
        throw new Error('Impersonation session token is invalid or expired.');
      }
      clearSessionState(null);
      setStoredToken(trimmed);
      try {
        const res = await apiRequest<{
          user: AuthenticatedUser;
          scope: TenantScope;
        }>('/auth/me');
        setUser(res.user);
        setScope(res.scope);
        setSessionNotice(null);
        return res.user;
      } catch (err) {
        clearSessionState(null);
        throw err;
      }
    },
    [clearSessionState],
  );

  const logout = useCallback(() => {
    clearSessionState(null);
  }, [clearSessionState]);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      scope,
      isAuthenticated: Boolean(user),
      isLoading,
      sessionNotice,
      clearSessionNotice,
      login,
      loginWithToken,
      logout,
    }),
    [
      user,
      scope,
      isLoading,
      sessionNotice,
      clearSessionNotice,
      login,
      loginWithToken,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
