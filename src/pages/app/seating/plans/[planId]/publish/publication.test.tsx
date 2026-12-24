import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import SeatingPublishPage from './page';

const db = vi.hoisted(() => ({ rpc: vi.fn(), failed: false, confirmed: false }));
vi.mock('react-router-dom', () => ({ useParams: () => ({ planId: 'p' }), useNavigate: () => vi.fn() }));
vi.mock('@/components/feature/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/hooks/useActiveWedding', () => ({ useActiveWedding: () => ({ weddingId: 'w' }) }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: db.rpc,
    from(table: string) {
      const data = table === 'guests' ? [{ id: 'a', rsvp_status: db.confirmed ? 'accepted' : 'pending' }] : [];
      return {
        select() { return this; }, eq() { return this; }, is() { return this; },
        in() { return this; }, order() { return this; }, limit() { return this; },
        maybeSingle() {
          return { data: table === 'seating_plans' ? { id: 'p', name: 'QA', status: 'draft', event_type: 'reception', revision: 1 } : null };
        },
        data, count: data.length, error: db.failed && table === 'guests' ? { message: 'failed' } : null,
      };
    },
  },
}));
beforeEach(() => { db.failed = false; db.confirmed = false; db.rpc.mockReset(); });
afterEach(cleanup);

it('warns on pending guests and leaves the plan unpublished after an RPC error', async () => {
  db.rpc.mockResolvedValue({ error: { message: 'failed' }, data: null });
  render(<SeatingPublishPage />);
  await screen.findByText(/1 pending without seats/);
  fireEvent.click(screen.getByRole('button', { name: /Publish seating plan/ }));
  await screen.findByText(/Could not confirm publication status/);
  expect(db.rpc).toHaveBeenCalledWith('set_seating_publication', expect.objectContaining({
    p_plan_id: 'p', p_wedding_id: 'w', p_revision: 1, p_publish: true, p_public_lookup: false,
  }));
  expect(screen.queryByText('Currently published')).toBeNull();
});

it('blocks publication for an unseated confirmed guest', async () => {
  db.confirmed = true;
  render(<SeatingPublishPage />);
  const button = await screen.findByRole('button', { name: /Resolve failed checks/ });
  expect(button.hasAttribute('disabled')).toBe(true);
});

it('does not treat a failed read as an empty guest list', async () => {
  db.failed = true;
  render(<SeatingPublishPage />);
  await screen.findByRole('alert');
  expect(screen.queryByRole('button', { name: /Publish seating plan/ })).toBeNull();
  db.failed = false;
  fireEvent.click(screen.getByText('Retry'));
  await screen.findByText(/1 pending without seats/);
});
