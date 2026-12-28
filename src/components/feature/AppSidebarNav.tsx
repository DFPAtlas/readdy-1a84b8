import { Fragment, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import SidebarNavLink from '@/components/feature/SidebarNavLink';
import { useActiveWedding } from '@/hooks/useActiveWedding';
import { canSeeGuestNavItem } from '@/lib/guestToolAccess';

type GroupKey = 'plan' | 'guests' | 'share' | 'onTheDay' | 'after' | 'account';

interface SubLink {
  label: string;
  href: string;
  icon: string;
  helpKey?: string;
}

interface NavItem {
  label: string;
  href: string;
  icon: string;
  helpKey?: string;
  /** Extra paths that should also count as being inside this link. */
  extraPrefixes?: string[];
  /** Sub-pages are only shown while the couple is inside this area. */
  subArea?: (pathname: string) => boolean;
  subLinks?: SubLink[];
}

interface NavGroup {
  key: GroupKey;
  label: string;
  icon: string;
  items: NavItem[];
}

const inPath = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(`${base}/`);

// ── Top of the sidebar: always visible ──

const TOP_LINKS: NavItem[] = [
  { label: 'Dashboard', href: '/app/dashboard', icon: 'ri-dashboard-line', helpKey: 'nav-dashboard' },
  { label: 'Getting started', href: '/app/getting-started', icon: 'ri-guide-line' },
];

// ── The five planning groups, in the order couples plan a wedding ──

const GROUPS: NavGroup[] = [
  {
    key: 'plan',
    label: 'Plan',
    icon: 'ri-compass-3-line',
    items: [
      { label: 'Wedding details', href: '/app/wedding', icon: 'ri-heart-line' },
      { label: 'Tasks', href: '/app/tasks', icon: 'ri-calendar-check-line', helpKey: 'nav-tasks' },
      {
        label: 'Budget',
        href: '/app/budget',
        icon: 'ri-money-pound-circle-line',
        helpKey: 'nav-budget',
        subArea: (pathname) => inPath(pathname, '/app/budget'),
        subLinks: [
          { label: 'Categories', href: '/app/budget/categories', icon: 'ri-list-check' },
          { label: 'Payments', href: '/app/budget/payments', icon: 'ri-bank-card-line' },
          { label: 'Reports', href: '/app/budget/reports', icon: 'ri-bar-chart-line' },
          { label: 'Set budget', href: '/app/budget/settings', icon: 'ri-settings-3-line' },
          { label: 'Vendor payments', href: '/app/budget/suppliers', icon: 'ri-file-list-3-line' },
          { label: 'Gift fund', href: '/app/budget/gift-funding', icon: 'ri-hand-heart-line' },
        ],
      },
      { label: 'Vendors', href: '/app/suppliers', icon: 'ri-contacts-book-line', helpKey: 'nav-suppliers' },
      { label: 'Styleboard', href: '/app/styleboard', icon: 'ri-palette-line' },
      { label: 'Calendar', href: '/app/calendar', icon: 'ri-calendar-2-line' },
    ],
  },
  {
    key: 'guests',
    label: 'Guests',
    icon: 'ri-group-line',
    items: [
      {
        label: 'Guests',
        href: '/app/guests',
        icon: 'ri-group-line',
        helpKey: 'nav-guests',
        subArea: (pathname) => inPath(pathname, '/app/guests'),
        subLinks: [
          { label: 'Households', href: '/app/guests/households', icon: 'ri-home-4-line' },
          { label: 'Tags', href: '/app/guests/tags', icon: 'ri-price-tag-3-line' },
          { label: 'Import', href: '/app/guests/import', icon: 'ri-upload-line' },
          { label: 'Export', href: '/app/guests/export', icon: 'ri-download-line' },
        ],
      },
      {
        label: 'Invitations & RSVPs',
        href: '/app/invitations',
        icon: 'ri-mail-send-line',
        helpKey: 'nav-invitations',
        extraPrefixes: ['/app/rsvp-settings'],
        subArea: (pathname) => inPath(pathname, '/app/invitations') || pathname === '/app/rsvp-settings',
        subLinks: [
          { label: 'Create design', href: '/app/invitations/design/new', icon: 'ri-paint-brush-line' },
          { label: 'Templates', href: '/app/invitations/templates', icon: 'ri-layout-line' },
          { label: 'RSVP settings', href: '/app/rsvp-settings', icon: 'ri-settings-3-line' },
        ],
      },
      { label: 'Guest questions', href: '/app/questions', icon: 'ri-question-answer-line' },
      {
        label: 'Seating',
        href: '/app/seating',
        icon: 'ri-layout-grid-line',
        helpKey: 'nav-seating',
        subArea: (pathname) => inPath(pathname, '/app/seating'),
        subLinks: [{ label: 'Manage plans', href: '/app/seating/plans', icon: 'ri-list-check' }],
      },
    ],
  },
  {
    key: 'share',
    label: 'Share',
    icon: 'ri-share-forward-line',
    items: [
      { label: 'Wedding website', href: '/app/website', icon: 'ri-layout-4-line', helpKey: 'nav-website' },
      { label: 'Updates', href: '/app/updates', icon: 'ri-notification-3-line' },
      { label: 'Travel', href: '/app/travel', icon: 'ri-map-pin-line', helpKey: 'nav-travel' },
    ],
  },
  {
    key: 'onTheDay',
    label: 'On the day',
    icon: 'ri-sun-line',
    items: [
      { label: 'Schedule & events', href: '/app/schedule', icon: 'ri-calendar-event-line' },
      { label: 'Day timeline', href: '/app/timeline', icon: 'ri-time-line' },
      {
        label: 'Gallery & live wall',
        href: '/app/gallery',
        icon: 'ri-gallery-line',
        helpKey: 'nav-gallery',
        extraPrefixes: ['/app/gallery-control'],
      },
    ],
  },
  {
    key: 'after',
    label: 'After',
    icon: 'ri-heart-3-line',
    items: [
      { label: 'After the wedding', href: '/app/after-wedding', icon: 'ri-heart-line' },
      { label: 'Exports', href: '/app/exports', icon: 'ri-download-cloud-2-line' },
    ],
  },
];

// ── Pinned bottom: account and its sub-pages ──

const ACCOUNT_GROUP: NavGroup = {
  key: 'account',
  label: 'Account',
  icon: 'ri-user-settings-line',
  items: [
    { label: 'My profile', href: '/app/account/profile', icon: 'ri-user-line' },
    { label: 'Collaborators', href: '/app/collaborators', icon: 'ri-team-line' },
    { label: 'Account security', href: '/app/account/security', icon: 'ri-shield-user-line' },
    { label: 'Privacy & data', href: '/app/account/privacy', icon: 'ri-shield-check-line', helpKey: 'nav-settings' },
    { label: 'Activity', href: '/app/activity', icon: 'ri-history-line' },
  ],
};

const ALL_GROUPS = [...GROUPS, ACCOUNT_GROUP];

/** The group holding the page the couple is on, if any. */
function activeGroupKey(pathname: string): GroupKey | null {
  const withPath = (item: NavItem) =>
    pathname === item.href ||
    pathname.startsWith(`${item.href}/`) ||
    (item.extraPrefixes ?? []).some((prefix) => inPath(pathname, prefix));
  const match = ALL_GROUPS.find((group) => group.items.some(withPath));
  return match ? match.key : null;
}

export default function AppSidebarNav({
  onNavigate,
  showAdmin,
}: {
  onNavigate: () => void;
  showAdmin: boolean;
}) {
  const { pathname } = useLocation();
  const { permissions } = useActiveWedding();
  const visibleGroups = useMemo(
    () => GROUPS.map((group) => ({
      ...group,
      items: group.items
        .filter((item) => canSeeGuestNavItem(item.href, permissions))
        .map((item) => ({
          ...item,
          subLinks: item.subLinks?.filter((sub) => canSeeGuestNavItem(sub.href, permissions)),
        })),
    })),
    [permissions],
  );
  const [openGroup, setOpenGroup] = useState<GroupKey | null>(() => activeGroupKey(pathname));
  const [accountOpen, setAccountOpen] = useState<boolean>(() => activeGroupKey(pathname) === 'account');

  // Arriving on a page opens the group it belongs to; nothing else is remembered.
  useEffect(() => {
    const key = activeGroupKey(pathname);
    if (!key) return;
    if (key === 'account') {
      setAccountOpen(true);
      return;
    }
    setOpenGroup(key);
  }, [pathname]);

  const isItemActive = (item: NavItem) =>
    pathname === item.href ||
    pathname.startsWith(`${item.href}/`) ||
    (item.extraPrefixes ?? []).some((prefix) => inPath(pathname, prefix));

  const toggleGroup = (key: GroupKey) => {
    setOpenGroup((current) => (current === key ? null : key));
  };

  const renderPanel = (group: NavGroup, open: boolean, maxHeightClass: string) => (
    <div
      id={`sidebar-group-${group.key}`}
      className="grid transition-[grid-template-rows] duration-200 ease-out"
      style={{ gridTemplateRows: open ? '1fr' : '0fr' }}
      aria-hidden={!open}
    >
      <div className="overflow-hidden min-h-0">
        <div className={`space-y-0.5 pt-0.5 overflow-y-auto overscroll-contain ${maxHeightClass}`}>
          {group.items.map((item) => (
            <Fragment key={item.href}>
              <SidebarNavLink
                href={item.href}
                icon={item.icon}
                label={item.label}
                helpKey={item.helpKey}
                isActive={isItemActive(item)}
                onClick={onNavigate}
                compact
                focusable={open}
              />
              {item.subArea?.(pathname) &&
                item.subLinks?.map((sub) => (
                  <SidebarNavLink
                    key={sub.href}
                    href={sub.href}
                    icon={sub.icon}
                    label={sub.label}
                    helpKey={sub.helpKey}
                    sub
                    compact
                    focusable={open}
                    isActive={pathname === sub.href}
                    onClick={onNavigate}
                  />
                ))}
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  );

  const renderGroupHeading = (group: NavGroup, open: boolean, onToggle: () => void, controls: string) => {
    const hasActive = group.items.some(isItemActive);
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={controls}
        className={`w-full flex items-center gap-3 px-3 py-1.5 rounded-md font-label text-sm transition-colors cursor-pointer whitespace-nowrap ${
          open || hasActive
            ? 'text-foreground-900 bg-background-50'
            : 'text-foreground-700 hover:bg-background-100 hover:text-foreground-900'
        }`}
      >
        <i
          className={`${group.icon} w-5 text-center text-base ${
            open || hasActive ? 'text-primary-600' : 'text-primary-400'
          }`}
        />
        <span className="flex-1 text-left font-medium">{group.label}</span>
        <span className="w-4 h-4 flex items-center justify-center">
          <i
            className={`ri-arrow-down-s-line text-base transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </span>
      </button>
    );
  };

  return (
    <>
      <nav
        className="flex-1 min-h-0 overflow-y-auto py-2 px-3"
        role="navigation"
        aria-label="App navigation"
      >
        <div className="space-y-0.5">
          {TOP_LINKS.map((link) => (
            <SidebarNavLink
              key={link.href}
              href={link.href}
              icon={link.icon}
              label={link.label}
              helpKey={link.helpKey}
              isActive={isItemActive(link)}
              onClick={onNavigate}
              compact
            />
          ))}

          <div className="pt-1">
            {visibleGroups.map((group) => {
              const open = openGroup === group.key;
              return (
                <Fragment key={group.key}>
                  {renderGroupHeading(group, open, () => toggleGroup(group.key), `sidebar-group-${group.key}`)}
                  {renderPanel(group, open, 'max-h-[calc(100dvh-34rem)]')}
                </Fragment>
              );
            })}
          </div>

          {showAdmin && (
            <div className="pt-2">
              {/* Product Insights group */}
              <div className="pt-1">
                <div className="px-3 py-1 text-xs text-foreground-400 font-label tracking-wider uppercase">
                  Product Insights
                </div>
                {[
                  { href: '/app/admin/analytics', icon: 'ri-line-chart-line', label: 'Analytics' },
                  { href: '/app/admin/feedback', icon: 'ri-feedback-line', label: 'Feedback' },
                  { href: '/app/admin/improvements', icon: 'ri-rocket-line', label: 'Improvements' },
                ].map((link) => (
                  <SidebarNavLink
                    key={link.href}
                    href={link.href}
                    icon={link.icon}
                    label={link.label}
                    isActive={pathname === link.href}
                    onClick={onNavigate}
                  />
                ))}
              </div>
              <div className="border-t border-secondary-100 my-1" />
              {/* Data Protection group */}
              <div className="pt-1">
                <div className="px-3 py-1 text-xs text-foreground-400 font-label tracking-wider uppercase">
                  Data Protection
                </div>
                {[
                  { href: '/app/admin/backups', icon: 'ri-database-2-line', label: 'Backups' },
                  { href: '/app/admin/recovery', icon: 'ri-restart-line', label: 'Recovery' },
                  { href: '/app/admin/data-protection', icon: 'ri-shield-check-line', label: 'Data Protection' },
                ].map((link) => (
                  <SidebarNavLink
                    key={link.href}
                    href={link.href}
                    icon={link.icon}
                    label={link.label}
                    isActive={pathname === link.href}
                    onClick={onNavigate}
                  />
                ))}
              </div>
              <div className="border-t border-secondary-100 my-1" />
              {/* Performance */}
              <SidebarNavLink
                href="/app/admin/performance"
                icon="ri-speed-up-line"
                label="Performance"
                isActive={pathname === '/app/admin/performance'}
                onClick={onNavigate}
              />
              <SidebarNavLink
                href="/app/admin/operations"
                icon="ri-pulse-line"
                label="Operations"
                isActive={
                  pathname === '/app/admin/operations' || pathname.startsWith('/app/admin/')
                }
                onClick={onNavigate}
              />
            </div>
          )}
        </div>
      </nav>

      <div className="shrink-0 border-t border-secondary-100 px-3 py-2">
        <SidebarNavLink
          href="/app/notifications"
          icon="ri-notification-3-line"
          label="Notifications"
          isActive={pathname === '/app/notifications'}
          onClick={onNavigate}
          compact
        />
        <SidebarNavLink
          href="/app/support"
          icon="ri-customer-service-2-line"
          label="Support"
          isActive={pathname === '/app/support'}
          onClick={onNavigate}
          compact
        />
        {renderGroupHeading(ACCOUNT_GROUP, accountOpen, () => setAccountOpen((previous) => !previous), 'sidebar-group-account')}
        {renderPanel(ACCOUNT_GROUP, accountOpen, 'max-h-[40vh]')}
      </div>
    </>
  );
}