import { ChevronDown, ChevronRight, Menu, Search, X, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { TenantLogo } from '../../components/TenantLogo';
import { useTenant } from '../../context/TenantContext';
import {
  ROLE_PORTAL_LABELS,
  SIDEBAR_SECTIONS,
  type NavItem,
} from '../../config/navigation.config';
import type { AuthenticatedUser } from '../../types/notesheet.types';

interface SidebarProps {
  user: AuthenticatedUser | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  user,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { tenant, isMasterAdminHost } = useTenant();
  const isPlatformMode =
    user?.role === 'SUPER_ADMIN' || (isMasterAdminHost && !user);
  const brandTenant =
    user?.role === 'SUPER_ADMIN'
      ? {
          id: 1,
          slug: 'jmg-platform',
          code: 'JMG',
          name: 'Jay Murlidhar Group',
          shortName: 'Jay Murlidhar Group',
          logoUrl: null,
          tagline: 'Master SaaS Platform Administration',
          isActive: true,
        }
      : tenant;
  const { pathname } = useLocation();
  const [menuQuery, setMenuQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    'student-academic': true,
    'faculty-academic': true,
    'admin-academic': true,
  });
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const isRoleAllowedForItem = (item: NavItem): boolean => {
    if (item.excludedRoles && user && item.excludedRoles.includes(user.role)) {
      return false;
    }
    if (item.allowedRoles && user && !item.allowedRoles.includes(user.role)) {
      return false;
    }
    return true;
  };

  useEffect(() => {
    for (const section of SIDEBAR_SECTIONS) {
      for (const item of section.items) {
        if (
          item.children?.some((child) => pathname.startsWith(child.to))
        ) {
          setOpenGroups((prev) =>
            prev[item.id] ? prev : { ...prev, [item.id]: true },
          );
        }
      }
    }
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileOpen) {
        onCloseMobile();
        return;
      }
      if (
        e.key === '/' &&
        !collapsed &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [collapsed, mobileOpen, onCloseMobile]);

  const filteredSections = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    return SIDEBAR_SECTIONS.map((section) => ({
      ...section,
      items: section.items
        .map((item) => {
          if (!isRoleAllowedForItem(item)) return null;

          if (item.children && item.children.length > 0) {
            const allowedChildren = item.children.filter((c) =>
              isRoleAllowedForItem(c),
            );
            if (allowedChildren.length === 0) return null;

            if (!q) {
              return { ...item, children: allowedChildren };
            }
            const parentMatches =
              item.label.toLowerCase().includes(q) ||
              item.keywords?.some((kw) => kw.includes(q));
            const matchingChildren = allowedChildren.filter(
              (c) =>
                c.label.toLowerCase().includes(q) ||
                c.keywords?.some((kw) => kw.includes(q)),
            );
            if (parentMatches) {
              return { ...item, children: allowedChildren };
            }
            if (matchingChildren.length > 0) {
              return { ...item, children: matchingChildren };
            }
            return null;
          }

          if (!q) return item;
          const matches =
            item.label.toLowerCase().includes(q) ||
            item.keywords?.some((kw) => kw.includes(q));
          return matches ? item : null;
        })
        .filter((item): item is NavItem => item !== null),
    })).filter((section) => section.items.length > 0);
  }, [menuQuery, user]);

  const isNavItemActive = (item: NavItem, routerIsActive: boolean): boolean => {
    if (routerIsActive) return true;
    if (
      item.id === 'notesheet-queue' &&
      pathname.startsWith('/notesheets/')
    ) {
      return true;
    }
    if (item.children?.some((child) => pathname.startsWith(child.to))) {
      return true;
    }
    return false;
  };

  const renderSidebarBody = (isCollapsed: boolean, isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col bg-white">
      {/* Brand + Collapse Header */}
      <div
        className={`flex border-b border-slate-200/80 ${
          isCollapsed
            ? 'flex-col items-center justify-center gap-1.5 px-2 py-2'
            : 'h-14 items-center justify-between gap-2 px-3'
        }`}
      >
        {!isCollapsed ? (
          <Link
            to={
              user?.role === 'STUDENT'
                ? '/student/dashboard'
                : user?.role === 'SUPER_ADMIN'
                  ? '/admin/tenants'
                  : '/dashboard'
            }
            onClick={isMobileDrawer ? onCloseMobile : undefined}
            title={brandTenant?.name ?? 'University ERP'}
            className="flex min-w-0 flex-1 items-center"
          >
            <TenantLogo
              tenant={brandTenant}
              variant="wide"
              className={
                isPlatformMode
                  ? 'h-10 max-h-10 w-auto max-w-[185px] object-contain'
                  : 'h-11 w-auto max-w-[195px] object-contain'
              }
            />
          </Link>
        ) : (
          <Link
            to={
              user?.role === 'STUDENT'
                ? '/student/dashboard'
                : user?.role === 'SUPER_ADMIN'
                  ? '/admin/tenants'
                  : '/dashboard'
            }
            title={brandTenant?.name ?? 'University ERP'}
            className="flex h-9 w-9 items-center justify-center overflow-hidden"
          >
            <TenantLogo
              tenant={brandTenant}
              variant="square"
              className="h-full w-full object-contain"
            />
          </Link>
        )}

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition ${
              isPlatformMode
                ? 'text-slate-600 hover:bg-fuchsia-50 hover:text-fuchsia-700 focus-visible:ring-2 focus-visible:ring-fuchsia-400 focus-visible:outline-none'
                : 'border border-orange-200 bg-orange-50/60 text-orange-600 hover:bg-orange-100'
            }`}
          >
            <Menu className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Quick Search & Active Role Badge */}
      {!isCollapsed && (
        <div className="space-y-2 border-b border-slate-100 px-3 py-2.5">
          {user?.role !== 'STUDENT' && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={menuQuery}
                onChange={(e) => setMenuQuery(e.target.value)}
                placeholder="Search menu..."
                aria-label="Search sidebar menu"
                className={`w-full rounded-md border border-slate-200 bg-slate-50/70 py-1 pr-7 pl-7.5 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none ${
                  isPlatformMode
                    ? 'focus:border-fuchsia-500'
                    : 'focus:border-orange-400'
                }`}
              />
              {menuQuery ? (
                <button
                  type="button"
                  onClick={() => setMenuQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1.5 right-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute top-1.5 right-1.5 rounded border border-slate-200 bg-white px-1 py-0.5 text-[10px] leading-none font-medium text-slate-400">
                  /
                </kbd>
              )}
            </div>
          )}

          {user && (
            <div
              className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-bold tracking-wide ${
                isPlatformMode
                  ? 'border-fuchsia-200/90 bg-gradient-to-r from-fuchsia-50 via-violet-50 to-sky-50 text-fuchsia-900'
                  : 'border-amber-200/90 bg-amber-50/90 text-amber-800'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isPlatformMode ? 'bg-fuchsia-600' : 'bg-orange-500'
                }`}
              />
              <Zap
                className={`h-3 w-3 ${
                  isPlatformMode ? 'text-violet-600' : 'text-amber-600'
                }`}
              />
              <span className="truncate">{ROLE_PORTAL_LABELS[user.role]}</span>
            </div>
          )}
        </div>
      )}

      {/* Navigation Sections */}
      <nav
        aria-label="Sidebar navigation"
        className="flex-1 space-y-3 overflow-y-auto px-2.5 py-2"
      >
        {filteredSections.length === 0 ? (
          !isCollapsed && (
            <p className="px-2 py-3 text-center text-xs text-slate-400">
              No matching menu items
            </p>
          )
        ) : (
          filteredSections.map((section) => (
            <div key={section.id} className="space-y-0.5">
              {!isCollapsed && section.title && (
                <p className="px-2 pb-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  {section.title}
                </p>
              )}

              {section.items.map((item) => {
                const Icon = item.icon;
                const hasChildren = Boolean(item.children && item.children.length > 0);

                if (hasChildren && !isCollapsed) {
                  const childActive = Boolean(
                    item.children?.some((c) => pathname.startsWith(c.to)),
                  );
                  const isExpanded =
                    menuQuery.trim().length > 0 ||
                    Boolean(openGroups[item.id]) ||
                    childActive;
                  return (
                    <div key={item.id} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenGroups((prev) => ({
                            ...prev,
                            [item.id]: !isExpanded,
                          }))
                        }
                        aria-expanded={isExpanded}
                        className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[13px] leading-tight transition ${
                          childActive
                            ? isPlatformMode
                              ? 'bg-fuchsia-50 font-semibold text-fuchsia-800'
                              : 'bg-orange-50 font-semibold text-orange-700'
                            : 'font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="ml-3 space-y-0.5 border-l border-slate-200 pl-2">
                          {item.children!.map((child) => {
                            const ChildIcon = child.icon;
                            return (
                              <NavLink
                                key={child.id}
                                to={child.to}
                                end={child.end}
                                onClick={isMobileDrawer ? onCloseMobile : undefined}
                                className={({ isActive }) =>
                                  `flex items-center gap-2 rounded-md px-2 py-1 text-[12px] leading-tight transition ${
                                    isActive
                                      ? isPlatformMode
                                        ? 'bg-gradient-to-r from-fuchsia-600 to-violet-600 font-semibold text-white shadow-xs'
                                        : 'bg-orange-600 font-semibold text-white shadow-xs'
                                      : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                  }`
                                }
                              >
                                <ChildIcon className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{child.label}</span>
                              </NavLink>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <NavLink
                    key={item.id}
                    to={item.to}
                    end={item.end}
                    title={isCollapsed ? item.label : undefined}
                    onClick={isMobileDrawer ? onCloseMobile : undefined}
                    className={({ isActive }) => {
                      const active = isNavItemActive(item, isActive);
                      return `flex items-center rounded-md text-[13px] leading-tight transition ${
                        isCollapsed
                          ? 'justify-center p-2'
                          : 'gap-2 px-2.5 py-1.5'
                      } ${
                        active
                          ? isPlatformMode
                            ? 'bg-gradient-to-r from-fuchsia-600 to-violet-600 font-semibold text-white shadow-xs'
                            : 'bg-orange-600 font-semibold text-white shadow-xs'
                          : 'font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                      }`;
                    }}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!isCollapsed && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))
        )}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-200 bg-white transition-all duration-200 lg:sticky lg:top-0 lg:block lg:h-screen print:hidden ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderSidebarBody(collapsed, false)}
      </aside>

      {/* Mobile Overlay Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-64 border-r border-slate-200 bg-white shadow-xl">
            {renderSidebarBody(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
