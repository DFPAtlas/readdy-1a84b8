import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import TableCardsPage from './table-cards/page';
import PlaceCardsPage from './place-cards/page';
import DayModePage from './day-mode/page';

type Row = Record<string, unknown>;
type Result = { data: unknown; error: Error | null };

// Shaped like the QA plan: 2 tables, 31 assignments, no individual seats chosen.
const TABLES = [
  { id: 't1', table_number: 1, name: 'QA Pair' },
  { id: 't2', table_number: 2, name: 'QA Reception' },
];
const pad = (n: number) => String(n).padStart(2, '0');
const makeAssignments = (asArray: boolean): Row[] => Array.from({ length: 31 }, (_, i) => {
  const table = TABLES[i < 2 ? 0 : 1];
  const wrap = (value: Row) => (asArray ? [value] : value);
  return {
    table_id: table.id,
    seating_seat_id: null,
    guests: wrap({ id: `g${i + 1}`, full_name: `QA Guest ${pad(i + 1)}`, guest_type: i === 30 ? 'supplier' : 'adult', meal_choice: null, dietary_requirements: null }),
    seating_tables: wrap(table),
    seating_seats: null,
  };
});

const db = vi.hoisted(() => ({
  assignments: [] as Array<Record<string, unknown>>,
  fail: '',
  unscoped: [] as string[],
  held: {} as Record<string, Promise<void>>,
  weddingId: 'w' as string | null,
}));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ planId: 'plan' }),
  useNavigate: () => vi.fn(),
}));
vi.mock('@/components/feature/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/hooks/useActiveWedding', () => ({ useActiveWedding: () => ({ weddingId: db.weddingId, loading: false }) }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from(table: string) {
      const filters: Record<string, string> = {};
      let search = '';
      const run = async (): Promise<Result> => {
        if (filters.wedding_id !== 'w') db.unscoped.push(table);
        await db.held[filters.table_id];
        if (db.fail === table) return { data: null, error: new Error('Unavailable') };
        if (table === 'seating_plans') return { data: { id: 'plan', name: 'QA plan', status: 'draft', event_type: 'reception' }, error: null };
        if (table === 'seating_tables') return { data: TABLES, error: null };
        if (table === 'seating_assignments') {
          return {
            data: db.assignments.filter((row) => (!filters.table_id || row.table_id === filters.table_id)
              && JSON.stringify(row.guests).toLowerCase().includes(search)),
            error: null,
          };
        }
        return { data: [], error: null };
      };
      const query = {
        select: () => query,
        order: () => query,
        limit: () => query,
        maybeSingle: () => query,
        eq(key: string, value: string) { filters[key] = value; return query; },
        ilike(_key: string, value: string) { search = value.replaceAll('%', '').toLowerCase(); return query; },
        then: (ok: (value: Result) => unknown, bad: (reason: unknown) => unknown) => run().then(ok, bad),
      };
      return query;
    },
  },
}));

beforeEach(() => {
  db.assignments = makeAssignments(false);
  db.fail = '';
  db.unscoped = [];
  db.held = {};
  db.weddingId = 'w';
});
afterEach(cleanup);

for (const [shape, asArray] of [['object', false], ['array', true]] as const) {
  it(`table cards list every table and guest (${shape} relations)`, async () => {
    db.assignments = makeAssignments(asArray);
    render(<TableCardsPage />);
    expect(await screen.findByText(/^2 tables/)).toBeTruthy();
    expect(screen.getAllByText(/^QA Guest \d\d$/)).toHaveLength(31);
    expect(db.unscoped).toEqual([]);
  });

  it(`place cards list every assigned guest (${shape} relations)`, async () => {
    db.assignments = makeAssignments(asArray);
    render(<PlaceCardsPage />);
    expect(await screen.findByText(/^31 guests/)).toBeTruthy();
    expect(screen.getAllByText(/^QA Guest \d\d$/)).toHaveLength(31);
    expect(db.unscoped).toEqual([]);
  });

  it(`day mode opens a table and finds a guest (${shape} relations)`, async () => {
    db.assignments = makeAssignments(asArray);
    render(<DayModePage />);
    fireEvent.click(await screen.findByRole('button', { name: /QA Reception/ }));
    expect(await screen.findAllByText(/^QA Guest \d\d$/)).toHaveLength(29);
    fireEvent.click(screen.getByRole('button', { name: /QA Pair/ }));
    await waitFor(() => expect(screen.getAllByText(/^QA Guest \d\d$/)).toHaveLength(2));

    fireEvent.change(screen.getByPlaceholderText('Search by name...'), { target: { value: 'guest 17' } });
    fireEvent.click(screen.getByRole('button', { name: 'Find' }));
    expect(await screen.findByText('QA Guest 17')).toBeTruthy();
    expect(db.unscoped).toEqual([]);
  });
}

it('place cards can leave suppliers out', async () => {
  render(<PlaceCardsPage />);
  await screen.findByText(/^31 guests/);
  fireEvent.click(screen.getByLabelText('Exclude suppliers'));
  expect(await screen.findByText(/^30 guests/)).toBeTruthy();
});

for (const [name, Page] of [['table cards', TableCardsPage], ['place cards', PlaceCardsPage]] as const) {
  it(`${name} report a failed load instead of printable empty cards, then recover`, async () => {
    db.fail = 'seating_assignments';
    render(<Page />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Print/ })).toBeNull();
    db.fail = '';
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findAllByText(/^QA Guest \d\d$/)).toHaveLength(31);
  });
}

it('day mode does not report a failed search as "no guests found"', async () => {
  render(<DayModePage />);
  await screen.findByRole('button', { name: /QA Pair/ });
  db.fail = 'seating_assignments';
  fireEvent.change(screen.getByPlaceholderText('Search by name...'), { target: { value: 'guest' } });
  fireEvent.click(screen.getByRole('button', { name: 'Find' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.queryByText(/No guests found/)).toBeNull();
});

it('day mode says when a table is empty and when it could not be loaded', async () => {
  db.assignments = db.assignments.filter((row) => row.table_id === 't2');
  render(<DayModePage />);
  fireEvent.click(await screen.findByRole('button', { name: /QA Pair/ }));
  expect(await screen.findByText('No guests assigned')).toBeTruthy();
  db.fail = 'seating_assignments';
  fireEvent.click(screen.getByRole('button', { name: /QA Reception/ }));
  expect(await screen.findByRole('alert')).toBeTruthy();
});

it('day mode ignores a slow reply for a table that is no longer selected', async () => {
  let release = () => {};
  db.held.t2 = new Promise<void>((resolve) => { release = resolve; });
  render(<DayModePage />);
  fireEvent.click(await screen.findByRole('button', { name: /QA Reception/ }));
  fireEvent.click(screen.getByRole('button', { name: /QA Pair/ }));
  expect(await screen.findAllByText(/^QA Guest \d\d$/)).toHaveLength(2);
  release();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(screen.getAllByText(/^QA Guest \d\d$/)).toHaveLength(2);
});

it('does not spin forever when there is no active wedding', () => {
  db.weddingId = null;
  for (const Page of [TableCardsPage, PlaceCardsPage, DayModePage]) {
    render(<Page />);
    expect(screen.getByText('Plan not found')).toBeTruthy();
    cleanup();
  }
});
