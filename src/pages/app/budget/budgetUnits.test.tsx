import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import CategoriesPage from './categories/page';
import PaymentsPage from './payments/page';
import ScenariosPage from './scenarios/page';
import SuppliersPage from './suppliers/page';

type Row = Record<string, unknown>;

const db = vi.hoisted(() => ({
  tables: {} as Record<string, Array<Record<string, unknown>>>,
  inserted: [] as Array<Record<string, unknown>>,
}));

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/components/feature/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/hooks/useActiveWedding', () => ({ useActiveWedding: () => ({ weddingId: 'w' }) }));
vi.mock('@/demo/useDemoDataSafe', () => ({ useDemoDataSafe: () => null }));
vi.mock('@/demo/demoConfig', () => ({ isDemoMode: false }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from(table: string) {
      let single = false;
      let added: Row | null = null;
      const query = {
        select: () => query, eq: () => query, is: () => query, order: () => query,
        maybeSingle() { single = true; return query; },
        single() { single = true; return query; },
        insert(row: Row) { added = { id: 'new', ...row }; db.inserted.push(row); return query; },
        then(ok: (value: { data: unknown; error: null }) => unknown) {
          const rows = db.tables[table] || [];
          return Promise.resolve({ data: added ?? (single ? rows[0] ?? null : rows), error: null }).then(ok);
        },
      };
      return query;
    },
  },
}));

const category = (id: string, name: string, planned: number, pct: number): Row =>
  ({ id, name, category_key: id, planned_amount: planned, suggested_percentage: pct });
const expense = (id: string, amount: number, extra: Row = {}): Row =>
  ({ id, title: id, category_id: 'venue', supplier_id: null, agreed_amount: amount, quoted_amount: 0, payment_status: 'booked', status: 'active', ...extra });
const payment = (id: string, amount: number, status: string, expense_id: string | null = null): Row =>
  ({ id, amount, status, expense_id, notes: id, due_at: '2027-01-10', payment_type: 'payment' });

const row = async (name: string | RegExp) => {
  const cells = within((await screen.findByText(name)).closest('tr') as HTMLElement).getAllByRole('cell');
  return cells.map((cell) => cell.textContent);
};
const card = async (label: string) => (await screen.findByText(label)).parentElement?.textContent;

beforeEach(() => {
  db.inserted = [];
  db.tables = {
    // As on the QA wedding: £12,345 budget with contingency inside it, and slightly less allocated.
    wedding_budgets: [{ planned_total: 12345 }],
    budget_categories: [category('venue', 'Venue', 2778, 25), category('contingency', 'Contingency', 1235, 10)],
  };
});
afterEach(cleanup);

it.each([
  ['nothing committed', [], '£0', '-£2,778'],
  ['pence under budget', [1000.25, 500.5], '£1,500.75', '-£1,277.25'],
  ['exactly on budget', [2778], '£2,778', '—'],
  ['over budget', [3000.99], '£3,000.99', '+£222.99'],
])('category amounts are in pounds: %s', async (_name, amounts, committed, variance) => {
  db.tables.budget_expenses = amounts.map((amount, i) => expense(`e${i}`, amount));
  render(<CategoriesPage />);
  await screen.findByText('Categories');
  const venueRow = (await screen.findAllByText('Venue')).map((el) => el.closest('tr')).find(Boolean) as HTMLElement;
  const cells = within(venueRow).getAllByRole('cell').map((cell) => cell.textContent);
  expect(cells.slice(1, 4)).toEqual(['£2,778', committed, variance]);
});

it('category progress is a true percentage', async () => {
  db.tables.budget_expenses = [expense('half', 1389)];
  const { container } = render(<CategoriesPage />);
  await screen.findByText('half');
  expect(container.querySelector<HTMLElement>('tbody tr [style*="width"]')?.style.width).toBe('50%');
});

it('payment totals are in pounds', async () => {
  db.tables.budget_payments = [
    payment('a', 100.1, 'paid'), payment('b', 200.2, 'paid'), payment('c', 750, 'scheduled'), payment('d', 49.99, 'overdue'),
  ];
  render(<PaymentsPage />);
  expect(await card('Total paid')).toBe('Total paid£300.30');
  const summary = screen.getByText('Total paid').closest('.grid') as HTMLElement;
  expect(summary.textContent).toContain('Upcoming£750');
  expect(summary.textContent).toContain('Overdue£49.99');
});

it('supplier cards, drawer and headline totals are in pounds', async () => {
  db.tables.wedding_suppliers = [
    { id: 's1', business_name: 'QA Barn', category: 'Venue', status: 'active' },
    { id: 's2', business_name: 'QA Band', category: 'Entertainment', status: 'active' },
  ];
  db.tables.budget_expenses = [expense('hire', 2000.5, { supplier_id: 's1' }), expense('set', 600, { supplier_id: 's2' })];
  db.tables.budget_payments = [payment('deposit', 500.25, 'paid', 'hire')];
  render(<SuppliersPage />);
  expect(await card('Total committed')).toBe('Total committed£2,600.50');
  expect(await card('Total paid')).toBe('Total paid£500.25');
  const barn = screen.getByText('QA Barn').closest('.card-default') as HTMLElement;
  for (const text of ['£2,000.50', '£500.25', '£1,500.25']) expect(within(barn).getByText(text)).toBeTruthy();
  fireEvent.click(barn);
  expect(await screen.findByText('Linked expenses')).toBeTruthy();
  expect(screen.getAllByText('£1,500.25')).toHaveLength(2);
});

it('scenarios compare with the configured budget and show what is allocated', async () => {
  db.tables.budget_scenarios = [
    { id: 'less', name: 'Smaller', total_budget: 10000, guest_count: 80, category_allocations: {} },
    { id: 'more', name: 'Bigger', total_budget: 12345.5, guest_count: null, category_allocations: {} },
    { id: 'same', name: 'Equal', total_budget: 12345, guest_count: null, category_allocations: {} },
  ];
  render(<ScenariosPage />);
  expect((await row('Current budget'))[1]).toBe('£12,345£4,013 allocated');
  const smaller = await row('Smaller');
  expect([smaller[1], smaller[3], smaller[4]]).toEqual(['£10,000', '£125.00', '-£2,345']);
  expect((await row('Bigger'))[4]).toBe('+£0.50');
  expect((await row('Equal'))[4]).toBe('Same');
});

it('uses the allocated total as the baseline when no overall budget is set', async () => {
  db.tables.wedding_budgets = [];
  render(<ScenariosPage />);
  expect((await row('Current budget'))[1]).toBe('£4,013');
});

it('a new scenario with the current total matches the current category amounts', async () => {
  render(<ScenariosPage />);
  await screen.findByText('Current budget');
  fireEvent.click(screen.getByRole('button', { name: 'New scenario' }));
  fireEvent.change(screen.getByPlaceholderText('e.g. Reduced guest list'), { target: { value: 'Copy' } });
  const total = screen.getByPlaceholderText('12,345') as HTMLInputElement;
  fireEvent.change(total, { target: { value: '12345' } });
  expect(total.checkValidity()).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Create scenario' }));
  await waitFor(() => expect(db.inserted).toHaveLength(1));
  expect(db.inserted[0]).toMatchObject({ total_budget: 12345, category_allocations: { venue: 22.5, contingency: 10 } });

  fireEvent.click(await screen.findByText('Copy'));
  expect(await row('Venue')).toEqual(['Venue', '22.5%', '£2,778', '£2,778', '—']);
  expect(await row('Contingency')).toEqual(['Contingency', '10%', '£1,235', '£1,235', '—']);
});
