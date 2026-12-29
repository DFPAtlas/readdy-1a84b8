import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import GuestToolsAccessGate from './GuestToolsAccessGate';
import { getPermissions } from '@/lib/permissions';
import type { WeddingRole } from '@/types/membership';

const wedding = vi.hoisted(() => ({
  loading: false,
  role: 'owner' as WeddingRole | null,
}));

vi.mock('@/hooks/useActiveWedding', () => ({
  useActiveWedding: () => ({
    loading: wedding.loading,
    permissions: getPermissions(wedding.role),
  }),
}));

vi.mock('@/components/feature/AppShell', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

function renderGate(requireExport = false) {
  return render(
    <MemoryRouter>
      <GuestToolsAccessGate requireExport={requireExport}>
        <p>Guest tools ready</p>
      </GuestToolsAccessGate>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  wedding.loading = false;
  wedding.role = 'owner';
});

describe('GuestToolsAccessGate', () => {
  it('shows guest tools to a planner', () => {
    wedding.role = 'planner';
    renderGate();
    expect(screen.getByText('Guest tools ready')).toBeTruthy();
    expect(screen.queryByText('No access')).toBeNull();
  });

  it('shows a no access state to a collaborator', () => {
    wedding.role = 'collaborator';
    renderGate();
    expect(screen.getByRole('heading', { name: 'No access' })).toBeTruthy();
    expect(screen.getByText(/does not allow access to guest details/)).toBeTruthy();
    expect(screen.queryByText('Guest tools ready')).toBeNull();
  });

  it('shows a no access state to a viewer', () => {
    wedding.role = 'viewer';
    renderGate();
    expect(screen.getByRole('heading', { name: 'No access' })).toBeTruthy();
    expect(screen.queryByText('Guest tools ready')).toBeNull();
  });

  it('lets a partner export guest CSV files', () => {
    wedding.role = 'partner';
    renderGate(true);
    expect(screen.getByText('Guest tools ready')).toBeTruthy();
  });

  it('blocks a planner from guest CSV export', () => {
    wedding.role = 'planner';
    renderGate(true);
    expect(screen.getByRole('heading', { name: 'No access' })).toBeTruthy();
    expect(screen.getByText('Your wedding role does not allow private data exports.')).toBeTruthy();
    expect(screen.queryByText('Guest tools ready')).toBeNull();
  });

  it('waits while wedding access is still loading', () => {
    wedding.loading = true;
    wedding.role = 'collaborator';
    renderGate();
    expect(screen.getByText('Checking your access…')).toBeTruthy();
    expect(screen.queryByText('No access')).toBeNull();
    expect(screen.queryByText('Guest tools ready')).toBeNull();
  });
});
