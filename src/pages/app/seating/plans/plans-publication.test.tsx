import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import SeatingPlansPage from './page';

const db = vi.hoisted(() => ({ navigate: vi.fn(), update: vi.fn(), published: false }));
vi.mock('react-router-dom', () => ({ useNavigate: () => db.navigate }));
vi.mock('@/components/feature/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/hooks/useActiveWedding', () => ({ useActiveWedding: () => ({ weddingId: 'w' }) }));
vi.mock('@/demo/useDemoDataSafe', () => ({ useDemoDataSafe: () => null }));
vi.mock('@/lib/seatingPlanNames', () => ({ rememberSeatingPlanName: vi.fn() }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from() {
      return {
        select() { return this; }, eq() { return this; }, order() { return this; }, neq() { return this; },
        update: db.update,
        data: [{ id: 'p', name: 'QA Plan', event_type: 'reception', status: db.published ? 'published' : 'draft',
          is_published: db.published, updated_at: '2027-01-02T00:00:00Z' }], error: null,
      };
    },
  },
}));
beforeEach(() => { db.published = false; db.navigate.mockReset(); db.update.mockReset(); });
afterEach(cleanup);

it('opens validated publication instead of changing the plan flags from the list', async () => {
  render(<SeatingPlansPage />);
  fireEvent.click(await screen.findByTitle('Publish'));
  expect(db.navigate).toHaveBeenCalledWith('/app/seating/plans/p/publish');
  expect(db.update).not.toHaveBeenCalled();
});

it('requires managing publication before archiving a published plan', async () => {
  db.published = true;
  render(<SeatingPlansPage />);
  const manage = await screen.findByTitle('Manage publication');
  expect(screen.getByTitle('Archive')).toHaveProperty('disabled', true);
  fireEvent.click(manage);
  expect(db.navigate).toHaveBeenCalledWith('/app/seating/plans/p/publish');
  expect(db.update).not.toHaveBeenCalled();
});
