import { useLocation } from 'react-router-dom';
import SidebarNavLink from '@/components/feature/SidebarNavLink';

const demoTopLinks = [
  { label: 'Dashboard', href: '/app/dashboard', icon: 'ri-dashboard-line', helpKey: 'nav-dashboard' },
  { label: 'Wedding details', href: '/app/wedding', icon: 'ri-heart-line' },
  { label: 'Styleboard', href: '/app/styleboard', icon: 'ri-palette-line' },
  { label: 'Notifications', href: '/app/notifications', icon: 'ri-notification-3-line' },
  { label: 'Activity', href: '/app/activity', icon: 'ri-history-line' },
  { label: 'Getting Started', href: '/app/getting-started', icon: 'ri-guide-line' },
];

const demoGuestLinks = [
  { label: 'All guests', href: '/app/guests', icon: 'ri-group-line', helpKey: 'nav-guests' },
  { label: 'Households', href: '/app/guests/households', icon: 'ri-home-4-line' },
  { label: 'Tags', href: '/app/guests/tags', icon: 'ri-price-tag-3-line' },
];

const demoInvitationLinks = [
  { label: 'All invitations', href: '/app/invitations', icon: 'ri-mail-send-line', helpKey: 'nav-invitations' },
  { label: 'Create design', href: '/app/invitations/design/new', icon: 'ri-paint-brush-line' },
  { label: 'RSVP settings', href: '/app/rsvp-settings', icon: 'ri-settings-3-line' },
  { label: 'Templates', href: '/app/invitations/templates', icon: 'ri-layout-line' },
];

const demoDayLinks = [
  { label: 'Schedule & Events', href: '/app/schedule', icon: 'ri-calendar-event-line' },
  { label: 'Calendar', href: '/app/calendar', icon: 'ri-calendar-2-line' },
  { label: 'Day Timeline', href: '/app/timeline', icon: 'ri-time-line' },
  { label: 'Exports', href: '/app/exports', icon: 'ri-download-cloud-2-line' },
  { label: 'After the wedding', href: '/app/after-wedding', icon: 'ri-heart-line' },
  { label: 'Support', href: '/app/support', icon: 'ri-customer-service-2-line' },
  { label: 'Seating', href: '/app/seating', icon: 'ri-layout-grid-line' },
  { label: 'Travel', href: '/app/travel', icon: 'ri-map-pin-line', helpKey: 'nav-travel' },
  { label: 'Gallery', href: '/app/gallery', icon: 'ri-gallery-line', helpKey: 'nav-gallery' },
];

/** The demo workspace keeps its original, flat sidebar. */
export default function DemoSidebarNav({ onNavigate }: { onNavigate: () => void }) {
  const { pathname } = useLocation();
  const isActive = (href: string) => pathname === href;
  const isGuestActive = (base: string) =>
    pathname === base ||
    (pathname.startsWith('/app/guests/') &&
      demoGuestLinks.every((sub) => pathname !== sub.href));
  const isGalleryActive = pathname === '/app/gallery' || pathname === '/app/gallery-control';

  return (
    <nav
      className="flex-1 overflow-y-auto py-3 px-3"
      role="navigation"
      aria-label="App navigation"
    >
      <div className="space-y-0.5">
        {demoTopLinks.map((link) => (
          <SidebarNavLink
            key={link.href}
            {...link}
            isActive={isActive(link.href)}
            onClick={onNavigate}
          />
        ))}

        <div className="pt-2">
          <div className="px-3 py-1 text-xs text-foreground-400 font-label tracking-wider uppercase">
            Guests &amp; Invites
          </div>
          {demoGuestLinks.map((link) => {
            const active = isActive(link.href) || (link.href === '/app/guests' && isGuestActive(link.href));
            return (
              <SidebarNavLink
                key={link.href}
                {...link}
                isActive={active}
                onClick={onNavigate}
              />
            );
          })}
          {demoInvitationLinks.map((link) => (
            <SidebarNavLink
              key={link.href}
              {...link}
              isActive={isActive(link.href)}
              onClick={onNavigate}
            />
          ))}
          <SidebarNavLink
            href="/app/questions"
            icon="ri-question-answer-line"
            label="Guest Questions"
            isActive={isActive('/app/questions')}
            onClick={onNavigate}
          />
          <SidebarNavLink
            href="/app/website"
            icon="ri-layout-4-line"
            label="Wedding Website"
            helpKey="nav-website"
            isActive={isActive('/app/website')}
            onClick={onNavigate}
          />
        </div>

        <div className="pt-2">
          <div className="px-3 py-1 text-xs text-foreground-400 font-label tracking-wider uppercase">
            Budget &amp; Vendors
          </div>
          <SidebarNavLink
            href="/app/budget"
            icon="ri-money-pound-circle-line"
            label="Budget"
            helpKey="nav-budget"
            isActive={isActive('/app/budget')}
            onClick={onNavigate}
          />
        </div>

        <div className="pt-2">
          <div className="px-3 py-1 text-xs text-foreground-400 font-label tracking-wider uppercase">
            Day-of Planning
          </div>
          {demoDayLinks.map((link) => (
            <SidebarNavLink
              key={link.href}
              {...link}
              isActive={link.href === '/app/gallery' ? isGalleryActive : isActive(link.href)}
              onClick={onNavigate}
            />
          ))}
        </div>
      </div>
    </nav>
  );
}