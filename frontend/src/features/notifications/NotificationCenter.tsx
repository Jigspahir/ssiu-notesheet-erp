import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  FileCheck2,
  Info,
  ShieldAlert,
  UserCog,
  X,
} from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  notificationsApi,
  type NotificationItem,
} from './notifications.api';

const POLL_INTERVAL_MS = 18_000;
const TOAST_AUTO_DISMISS_MS = 5_000;
const MAX_VISIBLE_TOASTS = 3;

interface NotificationsContextValue {
  notifications: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  toasts: NotificationItem[];
  refresh: () => Promise<void>;
  markRead: (id: number) => Promise<void>;
  markAllRead: () => Promise<void>;
  dismissToast: (id: number) => void;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(
  null,
);

function getTypeStyle(type: string): {
  icon: typeof Info;
  iconClass: string;
  accentBorder: string;
  dotClass: string;
} {
  switch (type) {
    case 'NOTESHEET_APPROVED':
      return {
        icon: CheckCircle2,
        iconClass: 'text-emerald-600',
        accentBorder: 'border-l-emerald-500',
        dotClass: 'bg-emerald-500',
      };
    case 'NOTESHEET_REJECTED':
      return {
        icon: ShieldAlert,
        iconClass: 'text-rose-600',
        accentBorder: 'border-l-rose-500',
        dotClass: 'bg-rose-500',
      };
    case 'NOTESHEET_RETURNED':
    case 'NOTESHEET_HOLD':
      return {
        icon: AlertTriangle,
        iconClass: 'text-amber-600',
        accentBorder: 'border-l-amber-500',
        dotClass: 'bg-amber-500',
      };
    case 'ASSIGNMENT_UPDATED':
      return {
        icon: UserCog,
        iconClass: 'text-indigo-600',
        accentBorder: 'border-l-indigo-500',
        dotClass: 'bg-indigo-500',
      };
    case 'NOTESHEET_ASSIGNED':
    case 'NOTESHEET_FORWARDED':
      return {
        icon: FileCheck2,
        iconClass: 'text-blue-600',
        accentBorder: 'border-l-blue-500',
        dotClass: 'bg-blue-500',
      };
    default:
      return {
        icon: Info,
        iconClass: 'text-blue-600',
        accentBorder: 'border-l-blue-500',
        dotClass: 'bg-blue-500',
      };
  }
}

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [toasts, setToasts] = useState<NotificationItem[]>([]);

  const initializedRef = useRef(false);
  const seenIdsRef = useRef<Set<number>>(new Set());
  const toastTimersRef = useRef<Map<number, number>>(new Map());
  const activeUserIdRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const lastFetchedAtRef = useRef(0);

  const clearAllTimers = useCallback(() => {
    toastTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    toastTimersRef.current.clear();
  }, []);

  const dismissToast = useCallback((id: number) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const scheduleToastDismiss = useCallback(
    (id: number) => {
      if (toastTimersRef.current.has(id)) return;
      const timer = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, TOAST_AUTO_DISMISS_MS);
      toastTimersRef.current.set(id, timer);
    },
    [],
  );

  const fetchFeed = useCallback(
    async (isInitial = false) => {
      if (!isAuthenticated || !user || inFlightRef.current) return;
      inFlightRef.current = true;
      lastFetchedAtRef.current = Date.now();
      if (isInitial) setLoading(true);
      try {
        const res = await notificationsApi.list(30);
        const list = res.notifications ?? [];
        const count =
          typeof res.unreadCount === 'number'
            ? res.unreadCount
            : typeof res.unread_count === 'number'
              ? res.unread_count
              : list.filter((n) => !n.isRead).length;

        setNotifications(list);
        setUnreadCount(count);

        if (!initializedRef.current) {
          for (const item of list) {
            seenIdsRef.current.add(item.id);
          }
          initializedRef.current = true;
        } else {
          const newlyArrived = list.filter(
            (item) => !item.isRead && !seenIdsRef.current.has(item.id),
          );
          for (const item of list) {
            seenIdsRef.current.add(item.id);
          }
          if (newlyArrived.length > 0) {
            const incoming = newlyArrived.slice(0, MAX_VISIBLE_TOASTS);
            setToasts((prev) => {
              const existingIds = new Set(prev.map((p) => p.id));
              const merged = [
                ...incoming.filter((n) => !existingIds.has(n.id)),
                ...prev,
              ];
              return merged.slice(0, MAX_VISIBLE_TOASTS);
            });
            for (const item of incoming) {
              scheduleToastDismiss(item.id);
            }
          }
        }
      } catch {
        // Silent background polling failure avoids noisy UI interruptions
      } finally {
        inFlightRef.current = false;
        if (isInitial) setLoading(false);
      }
    },
    [isAuthenticated, scheduleToastDismiss, user],
  );

  // Reset state cleanly if authenticated user changes or logs out
  useEffect(() => {
    const nextUserId = user?.userId ?? null;
    if (activeUserIdRef.current !== nextUserId) {
      activeUserIdRef.current = nextUserId;
      initializedRef.current = false;
      seenIdsRef.current.clear();
      clearAllTimers();
      setNotifications([]);
      setUnreadCount(0);
      setToasts([]);
    }
  }, [clearAllTimers, user?.userId]);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    void fetchFeed(true);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchFeed(false);
      }
    }, POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchedAtRef.current >= 5_000
      ) {
        void fetchFeed(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      clearAllTimers();
    };
  }, [clearAllTimers, fetchFeed, isAuthenticated, user]);

  const markRead = useCallback(async (id: number) => {
    setNotifications((prev) => {
      let decremented = false;
      const next = prev.map((n) => {
        if (n.id === id && !n.isRead) {
          decremented = true;
          return { ...n, isRead: true };
        }
        return n;
      });
      if (decremented) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      return next;
    });

    try {
      const res = await notificationsApi.markRead(id);
      if (typeof res.unreadCount === 'number') {
        setUnreadCount(res.unreadCount);
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  const markAllRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await notificationsApi.markAllRead();
    } catch {
      void fetchFeed(false);
    }
  }, [fetchFeed]);

  const refresh = useCallback(async () => {
    await fetchFeed(false);
  }, [fetchFeed]);

  return (
    <NotificationsContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        toasts,
        refresh,
        markRead,
        markAllRead,
        dismissToast,
      }}
    >
      {children}
    </NotificationsContext.Provider>
  );
}

function useNotifications() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error(
      'useNotifications must be used inside NotificationsProvider',
    );
  }
  return ctx;
}

export function NotificationBell() {
  const navigate = useNavigate();
  const { notifications, unreadCount, loading, refresh, markRead, markAllRead } =
    useNotifications();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void refresh();
    }
  };

  const handleItemClick = (item: NotificationItem) => {
    if (!item.isRead) {
      void markRead(item.id);
    }
    setOpen(false);
    navigate(item.targetUrl || '/dashboard');
  };

  return (
    <div ref={containerRef} className="relative print:hidden">
      <button
        type="button"
        onClick={handleToggle}
        title="Notifications"
        aria-label="Notifications"
        aria-expanded={open}
        className="relative inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
      >
        <Bell className="h-3.5 w-3.5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-orange-600 px-1 text-[9.5px] font-bold text-white shadow-2xs tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notification center"
          className="absolute right-0 z-50 mt-1.5 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-900">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700 tabular-nums">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
              >
                <CheckCheck className="h-3 w-3" />
                Mark all as read
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {loading && notifications.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-400">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-7 text-center">
                <Bell className="mx-auto mb-1.5 h-5 w-5 text-slate-300" />
                <p className="text-xs font-medium text-slate-600">
                  You&apos;re all caught up
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Workflow updates, queries, and ticket notices appear here.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const style = getTypeStyle(item.type);
                const Icon = style.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition hover:bg-slate-50 ${
                      !item.isRead ? 'bg-blue-50/35' : 'bg-white'
                    }`}
                  >
                    <Icon
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${style.iconClass}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`truncate text-xs ${
                            !item.isRead
                              ? 'font-semibold text-slate-900'
                              : 'font-medium text-slate-700'
                          }`}
                        >
                          {item.title}
                        </p>
                        <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-600">
                        {item.message}
                      </p>
                    </div>
                    {!item.isRead && (
                      <span
                        className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${style.dotClass}`}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function NotificationToastHost() {
  const navigate = useNavigate();
  const { toasts, markRead, dismissToast } = useNotifications();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 print:hidden"
    >
      {toasts.map((toast) => {
        const style = getTypeStyle(toast.type);
        const Icon = style.icon;
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border border-slate-200 border-l-4 ${style.accentBorder} bg-white/95 p-3 shadow-md backdrop-blur-xs transition hover:border-slate-300`}
          >
            <Icon
              className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconClass}`}
            />
            <button
              type="button"
              onClick={() => {
                dismissToast(toast.id);
                void markRead(toast.id);
                navigate(toast.targetUrl || '/dashboard');
              }}
              className="min-w-0 flex-1 text-left"
            >
              <p className="truncate text-xs font-semibold text-slate-900">
                {toast.title}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-600">
                {toast.message}
              </p>
              <span className="mt-1 inline-block text-[10px] font-semibold text-blue-600">
                Click to view &rarr;
              </span>
            </button>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Close notification"
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
