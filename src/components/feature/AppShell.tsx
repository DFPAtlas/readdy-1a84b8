import type * as React from "react";
import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { isDemoMode, DEMO_CONFIG } from '@/demo/demoConfig';
import { useDemoDataSafe } from '@/demo/useDemoDataSafe';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthProvider';
import { useActiveWedding } from '@/hooks/useActiveWedding';
import { useNotifications } from '@/hooks/useNotifications';
import { RELEASE_VERSION, IS_DEMO_MODE as IS_DEMO_MODE_ENV } from '@/lib/env';
import WeddingSelector from '@/components/feature/WeddingSelector';
import DemoGuide from '@/components/feature/DemoGuide';
import FocusTrap from '@/components/base/FocusTrap';
import HelpPointer from '@/components/feature/HelpPointer';
import SidebarNavLink from '@/components/feature/SidebarNavLink';
import AppSidebarNav from '@/components/feature/AppSidebarNav';
import DemoSidebarNav from '@/components/feature/DemoSidebarNav';
import Breadcrumbs from '@/components/base/Breadcrumbs';
import useAppBreadcrumbs from '@/hooks/useAppBreadcrumbs';
import type { AppNotification } from '@/types/notifications';
import { getNotificationIcon, getPriorityColor } from '@/types/notifications';

const DEMO_SESSION_KEY = 'vowora.demo.session';

// ── Account display helpers ──

function getInitials(name: string | null | undefined, email: string | null | undefined): string {
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
    return name.trim().charAt(0).toUpperCase();
  }
  if (email && email.includes('@')) return email.charAt(0).toUpperCase();
  return 'A';
}

function getDisplayLabel(profile: { first_name?: string | null; last_name?: string | null; display_name?: string | null; email?: string | null } | null): string {
  if (profile?.display_name) return profile.display_name;
  if (profile?.first_name && profile?.last_name) return `${profile.first_name} ${profile.last_name}`;
  if (profile?.first_name) return profile.first_name;
  if (profile?.email) return profile.email.split('@')[0];
  return 'Account';
}

// ── Sidebar contents, shared by the permanent rail and the phone drawer ──

interface SidebarContentProps {
  /** `rail` is the always-visible desktop column; `drawer` is the phone slide-over. */
  variant: 'rail' | 'drawer';
  onNavigate: () => void;
  limitedNavigation: boolean;
  isPlatformAdmin: boolean;
}

function SidebarContent({
  variant,
  onNavigate,
  limitedNavigation,
  isPlatformAdmin,
}: SidebarContentProps) {
  const { pathname } = useLocation();
  const isActive = (href: string) => pathname === href;

  return (
    <>
      <div className="flex items-center justify-between h-16 px-5 border-b border-secondary-100 shrink-0">
        <Link to="/" className="font-heading text-xl font-semibold text-foreground-900 cursor-pointer" onClick={onNavigate}>
          Vowora
        </Link>
        {variant === 'drawer' && (
          <button
            onClick={onNavigate}
            className="w-8 h-8 flex items-center justify-center rounded-md text-foreground-500 hover:bg-background-100 cursor-pointer"
            aria-label="Close menu"
          >
            <i className="ri-close-line text-lg" />
          </button>
        )}
      </div>

      {limitedNavigation ? (
        <nav className="flex-1 min-h-0 overflow-y-auto py-3 px-3" role="navigation" aria-label="App navigation">
          <div className="space-y-0.5">
            <SidebarNavLink href="/app/dashboard" icon="ri-dashboard-line" label="Dashboard" isActive={isActive('/app/dashboard')} onClick={onNavigate} />
            <SidebarNavLink href="/app/support" icon="ri-customer-service-2-line" label="Support" isActive={isActive('/app/support')} onClick={onNavigate} />
          </div>
        </nav>
      ) : isDemoMode ? (
        <DemoSidebarNav onNavigate={onNavigate} />
      ) : (
        <AppSidebarNav onNavigate={onNavigate} showAdmin={isPlatformAdmin} />
      )}

      <div className="p-3 border-t border-secondary-100 shrink-0">
        {!isDemoMode && (
          <div className="px-3 py-1.5 mb-1 rounded-md bg-background-50 border border-background-200">
            <div className="flex items-center gap-2">
              <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${RELEASE_VERSION !== 'dev' ? 'bg-green-500' : 'bg-amber-500'}`} title={RELEASE_VERSION !== 'dev' ? 'Release version' : 'Release version not configured'} />
              <span className="text-[10px] font-mono text-foreground-400">{RELEASE_VERSION !== 'dev' ? `v${RELEASE_VERSION}` : 'Release unlabelled'}</span>
            </div>
          </div>
        )}
        <Link
          to="/"
          className="flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-label text-foreground-500 hover:bg-background-100 hover:text-foreground-800 transition-colors cursor-pointer"
          onClick={onNavigate}
        >
          <i className="ri-arrow-left-line text-base w-5 text-center" />
          Back to website
        </Link>
        {/* Docked help pointer — the rail always shows it, the drawer from tablet width up */}
        <div className={variant === 'rail' ? 'mt-1' : 'mt-1 hidden md:block'}>
          <HelpPointer variant="inline" />
        </div>
      </div>
    </>
  );
}

// ── AppShell component ──

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const demoData = useDemoDataSafe();
  const { profile, user, signOut, isAuthenticated } = useAuth();
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const accountUserId = user?.id;
  useEffect(() => {
    let cancelled = false;
    setIsPlatformAdmin(false);
    if (isDemoMode || !accountUserId) return;
    supabase.from("platform_admins").select("user_id").eq("user_id", accountUserId).eq("active", true).maybeSingle().then(({data, error}) => {
      if (!cancelled) setIsPlatformAdmin(!error && !!data);
    });
    return () => { cancelled = true; };
  }, [accountUserId]);
  const { activeWedding, weddings } = useActiveWedding();
  const limitedNavigation = activeWedding?.role === 'viewer' || (!activeWedding && weddings.length > 0);
  const { unreadCount, notifications, markRead, markAllRead, loading: notifLoading, error: notifError } = useNotifications();
  const appBreadcrumbs = useAppBreadcrumbs();
  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  // Close sidebar on route change
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // Scroll to top on route change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  // From 1024px up the sidebar is a permanent rail, so the drawer is never needed.
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const handle = () => {
      if (query.matches) setSidebarOpen(false);
    };
    handle();
    query.addEventListener('change', handle);
    return () => query.removeEventListener('change', handle);
  }, []);

  // Track scroll position for the floating toggle (small screens only)
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 80);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Lock body scroll when the drawer is open
  useEffect(() => {
    if (sidebarOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [sidebarOpen]);

  // Close account menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpen]);

  // Close notification dropdown on outside click
  useEffect(() => {
    if (!notifOpen) return;
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [notifOpen]);

  // Global search keyboard shortcut (Ctrl+K / Cmd+K / /)
  useEffect(() => {
    if (limitedNavigation) return;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;
      if (isInput) return;
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !e.shiftKey)) {
        e.preventDefault();
        navigate('/app/search');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [navigate, limitedNavigation]);

  const handleLogout = async () => {
    setMenuOpen(false);
    if (isDemoMode) {
      localStorage.removeItem(DEMO_SESSION_KEY);
      navigate('/login');
    } else {
      await signOut();
      navigate('/login');
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    await new Promise((r) => setTimeout(r, 500));
    if (demoData) demoData.resetDemo();
    setResetting(false);
    setResetConfirmOpen(false);
    setMenuOpen(false);
  };

  // ── Account display data ──
  let displayName: string;
  let displayEmail: string;
  let initials: string;

  if (isDemoMode) {
    const demoWedding = demoData?.state.wedding;
    const partnerOne = demoWedding?.partner_one_name || 'Emma';
    displayName = `${partnerOne} ${demoWedding?.partner_two_name || 'James'}`;
    displayEmail = 'demo@vowora.uk';
    initials = `${partnerOne.charAt(0)}${(demoWedding?.partner_two_name || 'James').charAt(0)}`;
  } else if (isAuthenticated && profile) {
    displayName = getDisplayLabel(profile);
    displayEmail = profile.email || '';
    initials = getInitials(profile.display_name || `${profile.first_name || ''} ${profile.last_name || ''}`.trim(), profile.email);
  } else {
    displayName = 'Account';
    displayEmail = '';
    initials = 'A';
  }

  return (
    <div className="min-h-screen bg-background-50 flex">
      {/* Permanent sidebar rail — wide screens only, no menu button needed */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white border-r border-secondary-100 z-30"
        aria-label="Sidebar"
      >
        <SidebarContent
          variant="rail"
          onNavigate={() => undefined}
          limitedNavigation={limitedNavigation}
          isPlatformAdmin={isPlatformAdmin}
        />
      </aside>

      {/* Drawer overlay — smaller screens only */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/30 z-40"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Slide-over drawer with focus trap — smaller screens only */}
      <FocusTrap
        active={sidebarOpen}
        onEscape={() => setSidebarOpen(false)}
        className="lg:hidden fixed top-0 left-0 h-full w-64 bg-white z-50 flex flex-col"
      >
        <SidebarContent
          variant="drawer"
          onNavigate={() => setSidebarOpen(false)}
          limitedNavigation={limitedNavigation}
          isPlatformAdmin={isPlatformAdmin}
        />
      </FocusTrap>

      {/* Main content area */}
      <div className="flex-1 min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-secondary-100 flex items-center px-4 md:px-6">
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden w-8 h-8 flex items-center justify-center rounded-md text-foreground-500 hover:bg-background-100 hover:text-primary-500 cursor-pointer mr-3 transition-colors"
            aria-label="Open menu"
          >
            <i className="ri-menu-line text-lg" />
          </button>
          <div className="flex-1" />

          {/* Search button */}
          {!limitedNavigation && <button
            onClick={() => navigate('/app/search')}
            className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-secondary-200 bg-background-50 text-sm text-foreground-400 hover:text-foreground-600 hover:border-secondary-300 transition-colors cursor-pointer mr-3 whitespace-nowrap"
            aria-label="Search (Ctrl+K)"
            title="Search (Ctrl+K)"
          >
            <i className="ri-search-line text-sm" />
            <span className="text-xs font-label hidden lg:inline">Search...</span>
            <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded bg-secondary-100 text-[10px] font-mono text-foreground-400">⌘K</kbd>
          </button>}

          {/* Help button */}
          <button
            onClick={() => navigate('/app/help')}
            className="hidden sm:flex w-8 h-8 items-center justify-center rounded-lg text-foreground-500 hover:bg-background-100 hover:text-primary-500 transition-colors cursor-pointer mr-1"
            aria-label="Help Centre"
            title="Help Centre"
          >
            <i className="ri-question-line text-lg" />
          </button>

          {/* Notification bell */}
          <div className="relative mr-3" ref={notifRef}>
            <button
              onClick={() => setNotifOpen(!notifOpen)}
              className="relative w-8 h-8 flex items-center justify-center rounded-lg text-foreground-500 hover:bg-background-100 hover:text-primary-500 transition-colors cursor-pointer"
              aria-label={`Notifications${unreadCount > 0 ? ` — ${unreadCount} unread` : ''}`}
            >
              <i className="ri-notification-3-line text-lg" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold leading-none px-1 pointer-events-none">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {/* Notification dropdown */}
            {notifOpen && (
              <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white border border-secondary-100 rounded-xl shadow-lg z-30 py-1 animate-[fadeIn_0.15s_ease-out]">
                <div className="flex items-center justify-between px-4 py-3 border-b border-secondary-100">
                  <h2 className="text-sm font-label font-semibold text-foreground-900">Notifications</h2>
                  {unreadCount > 0 && (
                    <button
                      onClick={() => { markAllRead(); setNotifOpen(false); }}
                      className="text-xs text-primary-600 font-label hover:text-primary-700 cursor-pointer whitespace-nowrap"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-[400px] overflow-y-auto">
                  {notifications.slice(0, 8).length === 0 ? (
                    <div className="px-4 py-10 text-center">
                      <div className="w-10 h-10 mx-auto flex items-center justify-center rounded-full bg-background-100 text-foreground-300 mb-3">
                        <i className="ri-notification-off-line text-lg" />
                      </div>
                      <p className="text-sm text-foreground-500">{notifLoading ? 'Loading notifications…' : notifError || 'No notifications yet'}</p>
                    </div>
                  ) : (
                    notifications.slice(0, 8).map((n: AppNotification) => (
                      <button
                        key={n.id}
                        onClick={() => {
                          markRead(n.id);
                          navigate(n.route);
                          setNotifOpen(false);
                        }}
                        className={`w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-background-50 transition-colors cursor-pointer ${!n.readAt ? 'bg-primary-50/40' : ''}`}
                      >
                        <div className={`w-8 h-8 flex items-center justify-center rounded-full flex-shrink-0 mt-0.5 ${getPriorityColor(n.priority)}`}>
                          <i className={`${getNotificationIcon(n.type)} text-xs`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-foreground-800 font-label font-medium truncate">{n.title}</p>
                          <p className="text-xs text-foreground-500 mt-0.5 line-clamp-2">{n.message}</p>
                          <p className="text-[10px] text-foreground-400 font-label mt-1">
                            {(() => {
                              const d = new Date(n.createdAt);
                              const now = new Date();
                              const diff = now.getTime() - d.getTime();
                              if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
                              if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
                              return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
                            })()}
                          </p>
                        </div>
                        {!n.readAt && (
                          <span className="w-2 h-2 rounded-full bg-primary-500 flex-shrink-0 mt-1.5" />
                        )}
                      </button>
                    ))
                  )}
                </div>
                <div className="border-t border-secondary-100 px-4 py-2.5">
                  <Link
                    to="/app/notifications"
                    onClick={() => setNotifOpen(false)}
                    className="flex items-center justify-center gap-2 text-xs text-primary-600 font-label hover:text-primary-700 cursor-pointer py-1"
                  >
                    View all notifications
                    <i className="ri-arrow-right-line text-sm" />
                  </Link>
                </div>
              </div>
            )}
          </div>

          {!isDemoMode && <WeddingSelector />}
          {isDemoMode && (
            <span className="mr-3 px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 text-[10px] font-label font-medium tracking-wide uppercase whitespace-nowrap" title="Demo Mode — data is simulated and stored locally">
              Demo Account
            </span>
          )}

          {/* Account menu */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="w-8 h-8 flex items-center justify-center rounded-full bg-primary-100 text-primary-600 font-label text-sm font-semibold cursor-pointer hover:bg-primary-200 transition-colors"
              title="Account"
            >
              {initials}
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-full mt-2 w-56 bg-white border border-secondary-100 rounded-xl shadow-lg z-30 py-1.5 animate-[fadeIn_0.15s_ease-out]">
                {/* User info */}
                <div className="px-4 py-3 border-b border-secondary-100">
                  <p className="text-sm font-label font-semibold text-foreground-900">{displayName}</p>
                  {displayEmail && (
                    <p className="text-[11px] text-foreground-400 mt-0.5">{displayEmail}</p>
                  )}
                </div>

                {isDemoMode && (
                  <>
                    <div className="px-4 py-2 border-b border-secondary-100">
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[9px] font-label font-medium tracking-wide uppercase">
                        Demo Account
                      </span>
                    </div>
                    <button
                      onClick={() => { setMenuOpen(false); navigate('/demo-start'); }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-foreground-600 hover:bg-background-100 transition-colors cursor-pointer text-left whitespace-nowrap"
                    >
                      <i className="ri-settings-3-line text-base w-5 text-center" />
                      Demo start page
                    </button>
                    <div className="border-t border-secondary-100" />
                  </>
                )}

                {!isDemoMode && (
                  <>
                    <button
                      onClick={() => { setMenuOpen(false); navigate('/app/account/profile'); }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-foreground-600 hover:bg-background-100 transition-colors cursor-pointer text-left whitespace-nowrap"
                    >
                      <i className="ri-user-line text-base w-5 text-center" />
                      My Profile
                    </button>
                    <button
                      onClick={() => { setMenuOpen(false); navigate('/app/account/security'); }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-foreground-600 hover:bg-background-100 transition-colors cursor-pointer text-left whitespace-nowrap"
                    >
                      <i className="ri-shield-user-line text-base w-5 text-center" />
                      Account Security
                    </button>
                    <div className="border-t border-secondary-100" />
                  </>
                )}

                {isDemoMode && !resetConfirmOpen && (
                  <button
                    onClick={() => setResetConfirmOpen(true)}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors cursor-pointer text-left whitespace-nowrap"
                  >
                    <i className="ri-restart-line text-base w-5 text-center" />
                    Reset demo
                  </button>
                )}

                {isDemoMode && resetConfirmOpen && (
                  <div className="px-4 py-2.5">
                    <p className="text-xs text-red-600 mb-2">Reset all demo data?</p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleResetDemo}
                        disabled={resetting}
                        className="px-3 py-1.5 rounded-md bg-red-500 text-white text-xs font-label font-medium hover:bg-red-600 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {resetting ? 'Resetting...' : 'Confirm'}
                      </button>
                      <button
                        onClick={() => setResetConfirmOpen(false)}
                        className="px-3 py-1.5 text-xs text-foreground-500 hover:text-foreground-700 cursor-pointer whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-foreground-600 hover:bg-background-100 transition-colors cursor-pointer text-left whitespace-nowrap"
                >
                  <i className="ri-logout-box-r-line text-base w-5 text-center" />
                  Log out
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Breadcrumb trail — shown on every app page except full-height workspaces */}
        {appBreadcrumbs.length > 0 && (
          <div className="px-4 pt-4 md:px-6 lg:px-8">
            <Breadcrumbs items={appBreadcrumbs} />
          </div>
        )}

        {/* Page content */}
        <main id="main-content" className="p-4 md:p-6 lg:p-8" tabIndex={-1} role="main" aria-label="Page content">
          {children}
        </main>

        {/* Demo guide helper (demo mode only) */}
        <DemoGuide />

        {/* "What's this?" pointer — floats on phones, docks in the rail above */}
        <div className="md:hidden">
          <HelpPointer />
        </div>

        {/* Floating sidebar toggle — small screens only, once scrolled past the header */}
        {!sidebarOpen && (
          <button
            onClick={() => setSidebarOpen(true)}
            className={`lg:hidden fixed left-0 top-1/2 -translate-y-1/2 z-30 w-9 h-12 flex items-center justify-center bg-white border border-secondary-200 border-l-0 rounded-r-lg text-foreground-400 hover:text-primary-500 hover:bg-background-50 cursor-pointer transition-all duration-300 shadow-sm ${
              scrolled ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none'
            }`}
            aria-label="Open sidebar menu"
            title="Open sidebar"
          >
            <i className="ri-menu-line text-base" />
          </button>
        )}
      </div>

      {/* Style for fadeIn animation */}
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}