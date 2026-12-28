import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GuestsListPage from './page';
import GuestDetailPage from './[guestId]/page';
import ImportPage from './import/page';
import ExportPage from './export/page';
import HouseholdsPage from './households/page';
import TagsPage from './tags/page';
import { getPermissions } from '@/lib/permissions';
import type { WeddingRole } from '@/types/membership';

const wedding = vi.hoisted(() => ({
  role: 'collaborator' as WeddingRole | null,
}));

vi.mock('@/hooks/useActiveWedding', () => ({
  useActiveWedding: () => ({
    weddingId: 'w',
    loading: false,
    permissions: getPermissions(wedding.role),
  }),
}));

vi.mock('@/demo/demoConfig', async (original) => ({
  ...(await original<object>()),
  isDemoMode: false,
}));
vi.mock('@/demo/useDemoDataSafe', () => ({ useDemoDataSafe: () => null }));
vi.mock('@/components/feature/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/hooks/useGuestService', () => ({
  useGuestService: () => ({
    listGuests: vi.fn(async () => ({ guests: [], totalCount: 0 })),
    listHouseholds: vi.fn(async () => []),
    listTags: vi.fn(async () => []),
    getStats: vi.fn(async () => ({ unavailable: true })),
    getExportCount: vi.fn(async () => 0),
    getExportData: vi.fn(async () => []),
    recordActivity: vi.fn(async () => {}),
    weddingId: 'w',
  }),
}));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from() {
      const query: Record<string, unknown> = {};
      const chain = () => query;
      for (const method of ['select', 'eq', 'in', 'order', 'limit', 'range', 'ilike']) {
        query[method] = chain;
      }
      query.then = (ok: (value: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok);
      return query;
    },
  },
}));

function renderPage(page: ReactNode) {
  return render(<MemoryRouter>{page}</MemoryRouter>);
}

beforeEach(() => {
  wedding.role = 'collaborator';
});

describe('guest pages respect wedding roles', () => {
  it.each([
    ['guest list', <GuestsListPage key="list" />],
    ['guest detail', <GuestDetailPage key="detail" />],
    ['import', <ImportPage key="import" />],
    ['households', <HouseholdsPage key="households" />],
    ['tags', <TagsPage key="tags" />],
  ])('shows no access on the %s for a collaborator', (_label, page) => {
    renderPage(page);
    expect(screen.getByRole('heading', { name: 'No access' })).toBeTruthy();
  });

  it('shows no access on guest export for a planner', () => {
    wedding.role = 'planner';
    renderPage(<ExportPage />);
    expect(screen.getByRole('heading', { name: 'No access' })).toBeTruthy();
    expect(screen.getByText('Your wedding role does not allow private data exports.')).toBeTruthy();
  });

  it('shows no access on guest export for a collaborator', () => {
    renderPage(<ExportPage />);
    expect(screen.getByRole('heading', { name: 'No access' })).toBeTruthy();
  });
});
