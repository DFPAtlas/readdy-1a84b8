import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import SeatingConflictsPage from './page';

const db = vi.hoisted(() => ({
  navigate: vi.fn(),
  rows: [] as Array<Record<string, unknown>>,
  fail: '',
  writes: [] as string[],
  declined: true,
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ planId: 'plan' }),
  useNavigate: () => db.navigate,
}));
vi.mock('@/components/feature/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/hooks/useActiveWedding', () => ({ useActiveWedding: () => ({ weddingId: 'w' }) }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from(table: string) {
      const guest = { id: 'g', full_name: 'QA Guest', rsvp_status: db.declined ? 'declined' : 'accepted' };
      const filters: Record<string, string> = {};
      return {
        select(columns: string) {
          if (table === 'seating_conflicts' && columns.includes('related_guest_id(')) throw Error('Missing relation');
          return this;
        },
        eq(key: string, value: string) { filters[key] = value; return this; },
        or() { return this; },
        maybeSingle() { return { data: { id: 'plan', name: 'QA' } }; },
        order() {
          if (filters.wedding_id !== 'w' || filters.seating_plan_id !== 'plan' || db.fail === 'read') {
            return { data: null, error: new Error('Read failed') };
          }
          return { data: [...db.rows], count: db.rows.length };
        },
        get data() {
          if (table === 'guests') return [guest];
          if (table === 'seating_assignments') return [{ guest_id: 'g', guests: guest, table_id: 't' }];
          return [];
        },
        get count() { return this.data.length; },
        get error() { return db.fail === table ? new Error('Unavailable') : null; },
        insert(rows: Array<Record<string, unknown>>) {
          if (table !== 'seating_conflicts') return {};
          db.writes.push('insert');
          if (db.fail === 'insert') return { error: new Error('Insert failed') };
          if (db.fail !== 'missing') db.rows.push(...rows.map((row) => ({ ...row, id: 'new' })));
          return {};
        },
        delete() { return this; },
        in(_key: string, ids: string[]) {
          db.writes.push('delete');
          db.rows = db.rows.filter((row) => !ids.includes(String(row.id)));
          return {};
        },
      };
    },
  },
}));

beforeEach(() => {
  db.rows = [];
  db.fail = '';
  db.writes = [];
  db.declined = true;
});
afterEach(cleanup);

async function run() {
  const buttons = await screen.findAllByRole('button', { name: /Run analysis/ });
  fireEvent.click(buttons[0]);
}

it('shows a seated decline after analysis and reload, then clears it after acceptance', async () => {
  const view = render(<SeatingConflictsPage />);
  await run();
  await screen.findByText('Declined guest seated');
  await screen.findByText(/Analysis complete.*1 conflict/);
  expect(screen.queryByText('No conflicts detected')).toBeNull();
  view.unmount();
  render(<SeatingConflictsPage />);
  await screen.findByText(/QA Guest.*has declined/);
  fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'high' } });
  await screen.findByText('No conflicts match these filters.');
  db.declined = false;
  await run();
  await screen.findByText(/Analysis complete.*0 conflict/);
  expect(db.rows).toHaveLength(0);
  expect(screen.getByText('No conflicts detected')).toBeTruthy();
});

it('shows a retry instead of a clean report after a failed query', async () => {
  db.fail = 'read';
  render(<SeatingConflictsPage />);
  await screen.findByRole('alert');
  expect(screen.queryByText('No conflicts detected')).toBeNull();
  db.fail = '';
  fireEvent.click(screen.getByText('Retry'));
  await screen.findByText('No conflicts detected');
});

it.each(['guests', 'insert'])('retains the previous report if %s fails', async (failure) => {
  db.rows = [{ id: 'old', status: 'open', severity: 'low', conflict_type: 'declined_guest_seated', summary: 'Old' }];
  db.fail = failure;
  render(<SeatingConflictsPage />);
  await run();
  await screen.findByRole('alert');
  expect(db.writes).not.toContain('delete');
  expect(db.rows[0].id).toBe('old');
  expect(screen.queryByText(/Analysis complete/)).toBeNull();
});

it('rejects a successful insert followed by an empty readback', async () => {
  db.fail = 'missing';
  render(<SeatingConflictsPage />);
  await run();
  await screen.findByRole('alert');
  expect(screen.queryByText(/Analysis complete|No conflicts detected/)).toBeNull();
});
