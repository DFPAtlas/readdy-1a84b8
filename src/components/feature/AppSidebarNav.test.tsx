import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppSidebarNav from './AppSidebarNav';
import { getPermissions } from '@/lib/permissions';
import type { WeddingRole } from '@/types/membership';

const wedding = vi.hoisted(() => ({
  role: 'owner' as WeddingRole | null,
}));

vi.mock('@/hooks/useActiveWedding', () => ({
  useActiveWedding: () => ({
    permissions: getPermissions(wedding.role),
  }),
}));

function renderNav(path = '/app/dashboard') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppSidebarNav onNavigate={() => {}} showAdmin={false} />
    </MemoryRouter>,
  );
}

function openGuestsGroup() {
  fireEvent.click(screen.getByRole('button', { name: /Guests/ }));
}

beforeEach(() => {
  wedding.role = 'owner';
});

describe('AppSidebarNav guest tools', () => {
  it('shows Guests, Import and Export to an owner', () => {
    renderNav('/app/guests');
    expect(screen.getByRole('link', { name: 'Guests' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Import' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Export' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Households' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Tags' })).toBeTruthy();
  });

  it('shows guest tools except Export to a planner', () => {
    wedding.role = 'planner';
    renderNav('/app/guests');
    expect(screen.getByRole('link', { name: 'Guests' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Import' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Export' })).toBeNull();
  });

  it('hides Guests, Import and Export from a collaborator', () => {
    wedding.role = 'collaborator';
    renderNav();
    openGuestsGroup();
    expect(screen.queryByRole('link', { name: 'Guests' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Import' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Export' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Invitations & RSVPs' })).toBeTruthy();
  });

  it('hides Guests, Import and Export from a viewer', () => {
    wedding.role = 'viewer';
    renderNav();
    openGuestsGroup();
    expect(screen.queryByRole('link', { name: 'Guests' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Import' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Export' })).toBeNull();
  });
});
