import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import ResponsesPage from './invitations/responses/page';
import InvitationsPage from './invitations/page';
import GuestsPage from './guests/page';
import NotificationsPage from './notifications/page';
import WorkspaceActivity from '@/components/feature/WorkspaceActivity';
import { GalleryThumbnail, GalleryMedia } from '../guest/[accessId]/gallery/components/GalleryComponents';
import type { GalleryAsset } from '@/types/access';
import GuestJourney from '../home/components/GuestJourney';
import GettingTherePage from '../guest/[accessId]/travel/getting-there/page';

type Row = Record<string, unknown>;
const env = vi.hoisted(() => ({
  tables: {} as Record<string, Array<Record<string, unknown>>>,
  fail: [] as string[],
  held: {} as Record<string, Promise<void>>,
  weddingLoading: false,
  events: [] as unknown[],
}));

vi.mock('react-router-dom', () => {
  const params = new URLSearchParams();
  const navigate = () => {};
  return {
    useNavigate: () => navigate, useParams: () => ({ accessId: 'a' }), useSearchParams: () => [params, () => {}],
    Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
  };
});
vi.mock('@/demo/demoConfig', async (original) => ({ ...(await original<object>()), isDemoMode: false }));
vi.mock('@/demo/useDemoDataSafe', () => ({ useDemoDataSafe: () => null }));
vi.mock('@/context/AuthProvider', () => {
  const user = { id: 'u' };
  return { useAuth: () => ({ user }) };
});
vi.mock('@/components/base/ScrollReveal', () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@/components/feature/AppShell', () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@/hooks/useInvitationSend', () => ({ useInvitationSend: () => ({ sendingIds: new Set() }) }));
vi.mock('@/hooks/useActiveWedding', () => ({
  useActiveWedding: () => ({
    weddingId: env.weddingLoading ? null : 'w',
    loading: env.weddingLoading,
    permissions: {
      canManageGuests: true,
      canViewGuestContactDetails: true,
      canExportPrivateData: true,
      canManageInvitations: true,
    },
  }),
}));
vi.mock('@/hooks/useGuestPortal', () => ({
  useGuestPortal: () => ({ loading: false, error: null, data: { wedding: {}, portal_settings: { show_travel: true }, weddingVenues: [], events: env.events } }),
}));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from(table: string) {
      const filters: Array<[string, unknown]> = [];
      let columns = '';
      const run = async () => {
        const key = filters.some(([k]) => k === 'delivery_status') ? table + ':delivery' : table;
        await env.held[key];
        if (table === 'task_activity_log' && columns.split(',').some((column) => column.trim() === 'summary')) return { data: null, count: null, error: new Error('Column summary does not exist') };
        if (env.fail.includes(key)) return { data: null, count: null, error: new Error('Unavailable') };
        const data = (env.tables[table] || []).filter((row) => filters.every(([k, v]) => !(k in row) || row[k] === v));
        return { data, count: data.length, error: null };
      };
      const query: Row = { then: (ok: never, bad: never) => run().then(ok, bad) };
      for (const m of ['select', 'in', 'is', 'not', 'or', 'gte', 'lte', 'order', 'limit', 'range', 'ilike', 'neq']) query[m] = () => query;
      query.select = (value: string) => { columns = value; return query; };
      query.eq = (k: string, v: unknown) => { filters.push([k, v]); return query; };
      return query;
    },
  },
}));

const guest = (id: number, rsvp_status: string): Row => ({ id: `g${id}`, full_name: `Guest ${id}`, status: 'active', guest_type: 'adult', rsvp_status });
const card = (label: string) => screen.getAllByText(label).find((el) => el.tagName === 'P')!.parentElement!.textContent;

beforeEach(() => { env.tables = {}; env.fail = []; env.held = {}; env.weddingLoading = false; env.events = []; });
afterEach(cleanup);

it('response rate includes answers the couple recorded, and labels online replies', async () => {
  env.tables.guests = Array.from({ length: 32 }, (_, i) => guest(i, i < 28 ? 'accepted' : i < 31 ? 'pending' : 'declined'));
  env.tables.rsvp_responses = [0, 1].map((i) => ({ guest_id: `g${i}`, response_status: 'attending', submitted_at: '2026-12-10T12:00:00Z' }));
  render(<ResponsesPage />);
  await screen.findByText('Response rate');
  expect(card('Response rate')).toBe('91%Response rate2 replied online');
});

it('invitation cards wait for their totals, and a failed total is not shown as zero', async () => {
  let release = () => {};
  env.held['invitations:delivery'] = new Promise<void>((resolve) => { release = resolve; });
  env.fail = ['invitations:delivery'];
  env.tables.invitations = [{ id: 'i', internal_name: 'QA invite', status: 'sent', delivery_status: 'pending' }];
  render(<InvitationsPage />);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(screen.getByText('Loading invitations...')).toBeTruthy();
  release();
  await waitFor(() => expect(card('Sent')).toBe('1Sent'));
  expect(card('Delivered')).toBe('—Delivered');
  expect(screen.getAllByText(/Delivery not confirmed/).length).toBeGreaterThan(0);
});

it('counts unsent invitations nobody can be emailed about', async () => {
  const to = (...emails: Array<string | null>) => emails.map((email) => ({ guest: { email } }));
  env.tables.invitations = [
    { id: '1', status: 'draft', delivery_method: 'email', recipients: to(null) },
    { id: '2', status: 'ready', delivery_method: 'both', recipients: [] },
    { id: '3', status: 'ready', delivery_method: 'email', recipients: to(null, 'qa@example.com') },
    { id: '4', status: 'draft', delivery_method: 'post', recipients: to(null) },
  ];
  render(<InvitationsPage />);
  await waitFor(() => expect(card('Missing email')).toBe('2Missing email'));
});

it('guest cards wait for their totals', async () => {
  let release = () => {};
  env.held.guest_tag_assignments = new Promise<void>((resolve) => { release = resolve; });
  env.tables.guests = [guest(1, 'accepted'), guest(2, 'pending')];
  render(<GuestsPage />);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(screen.getByText('Loading guests...')).toBeTruthy();
  release();
  await waitFor(() => expect(card('Total people')).toBe('2Total people'));
});

it('notifications do not claim "all caught up" while loading or when unavailable', async () => {
  env.weddingLoading = true;
  const { rerender } = render(<NotificationsPage />);
  expect(screen.getByText('Checking for updates…')).toBeTruthy();
  expect(screen.queryByText(/caught up/)).toBeNull();
  env.fail = ['rsvp_submissions', 'guest_questions', 'gallery_assets', 'gallery_reports', 'budget_payments', 'wedding_tasks', 'gift_fund_contributions'];
  env.weddingLoading = false;
  rerender(<NotificationsPage />);
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.queryByText(/caught up/)).toBeNull();
});

it('notifications say "all caught up" once loaded with nothing unread', async () => {
  render(<NotificationsPage />);
  expect(await screen.findByText('All caught up!')).toBeTruthy();
});

it('travel makes no promises before a venue is shared', () => {
  render(<GettingTherePage />);
  expect(screen.getByText('Location to be confirmed')).toBeTruthy();
  expect(screen.queryByText('By Train')).toBeNull();
});

it('travel shows an event venue with directions and general tips only', () => {
  env.events = [{ status: 'published', visibility: 'public', venue: { id: 'v', name: 'QA Hall', city: 'Hoddesdon' } }];
  render(<GettingTherePage />);
  expect(screen.getByText('QA Hall')).toBeTruthy();
  expect(screen.getByText('By Train')).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/parking is available|direct services|within walking distance/i);
});

it('loads task activity without requesting a non-existent summary column', async () => {
  env.tables.task_activity_log = [{ id: 't', wedding_id: 'w', action: 'task_created', created_at: '2026-12-27T12:00:00Z' }];
  render(<WorkspaceActivity />);
  expect(await screen.findByText('task created')).toBeTruthy();
  expect(screen.queryByText(/Some activity could not be loaded/)).toBeNull();
});

it('counts an empty active household and excludes archived or other-wedding households', async () => {
  env.tables.guests = [guest(1, 'pending')];
  env.tables.guest_households = [
    { id: 'h1', wedding_id: 'w', status: 'active' },
    { id: 'h2', wedding_id: 'w', status: 'archived' },
    { id: 'h3', wedding_id: 'other', status: 'active' },
  ];
  render(<GuestsPage />);
  await waitFor(() => expect(card('Households')).toBe('1Households'));
});

const media = (mime_type: string): GalleryAsset => ({
  id: 'media', title: 'QA media', mime_type, description: null, storage_path: 'qa/media',
  file_size: 100, width: null, height: null, moderation_status: 'approved', is_featured: false,
  uploaded_by_guest_id: null, is_favourited: false, signed_url: 'https://example.com/media',
  created_at: '2026-12-27T12:00:00Z',
});

it('does not use a video file as an image when a thumbnail is missing', () => {
  const { container } = render(<GalleryThumbnail asset={media('video/mp4')} />);
  expect(container.querySelector('img')).toBeNull();
  expect(screen.getByText('Video')).toBeTruthy();
});

it('opens video with native controls and still renders photos as images', () => {
  const { container, rerender } = render(<GalleryMedia asset={media('video/mp4')} />);
  expect(container.querySelector('video')?.controls).toBe(true);
  rerender(<GalleryMedia asset={media('image/jpeg')} />);
  expect(container.querySelector('video')).toBeNull();
  expect(screen.getByRole('img', { name: 'QA media' })).toBeTruthy();
});

it('links the example venue to a defined map location', () => {
  render(<GuestJourney />);
  const link = screen.getByRole('link', { name: 'Open example in Google Maps' });
  expect(link.getAttribute('href')).toContain('query=52.2053%2C0.1218');
  expect(link.getAttribute('href')).not.toContain('undefined');
});
