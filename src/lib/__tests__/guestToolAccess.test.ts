import { describe, expect, it } from 'vitest';
import { getPermissions } from '@/lib/permissions';
import {
  canAccessGuestDirectory,
  canExportGuestCsv,
  canSeeGuestNavItem,
} from '@/lib/guestToolAccess';
import type { WeddingRole } from '@/types/membership';

const directoryRoles: WeddingRole[] = ['owner', 'partner', 'planner'];
const blockedRoles: Array<WeddingRole | null> = ['collaborator', 'viewer', null];

describe('guest tool access', () => {
  it('lets owner, partner and planner open the guest directory', () => {
    for (const role of directoryRoles) {
      expect(canAccessGuestDirectory(getPermissions(role))).toBe(true);
    }
  });

  it('blocks collaborators, viewers and unsigned roles from the guest directory', () => {
    for (const role of blockedRoles) {
      expect(canAccessGuestDirectory(getPermissions(role))).toBe(false);
    }
  });

  it('requires canManageGuests and canViewGuestContactDetails together', () => {
    expect(canAccessGuestDirectory({
      canManageGuests: true,
      canViewGuestContactDetails: false,
      canExportPrivateData: false,
    })).toBe(false);
    expect(canAccessGuestDirectory({
      canManageGuests: false,
      canViewGuestContactDetails: true,
      canExportPrivateData: false,
    })).toBe(false);
  });

  it('lets only owner and partner export guest CSV files', () => {
    expect(canExportGuestCsv(getPermissions('owner'))).toBe(true);
    expect(canExportGuestCsv(getPermissions('partner'))).toBe(true);
    expect(canExportGuestCsv(getPermissions('planner'))).toBe(false);
    expect(canExportGuestCsv(getPermissions('collaborator'))).toBe(false);
    expect(canExportGuestCsv(getPermissions('viewer'))).toBe(false);
    expect(canExportGuestCsv(getPermissions(null))).toBe(false);
  });

  it('hides guest nav items the role cannot use', () => {
    const planner = getPermissions('planner');
    const collaborator = getPermissions('collaborator');
    const owner = getPermissions('owner');

    expect(canSeeGuestNavItem('/app/guests', owner)).toBe(true);
    expect(canSeeGuestNavItem('/app/guests/import', owner)).toBe(true);
    expect(canSeeGuestNavItem('/app/guests/export', owner)).toBe(true);

    expect(canSeeGuestNavItem('/app/guests', planner)).toBe(true);
    expect(canSeeGuestNavItem('/app/guests/import', planner)).toBe(true);
    expect(canSeeGuestNavItem('/app/guests/export', planner)).toBe(false);

    expect(canSeeGuestNavItem('/app/guests', collaborator)).toBe(false);
    expect(canSeeGuestNavItem('/app/guests/households', collaborator)).toBe(false);
    expect(canSeeGuestNavItem('/app/guests/tags', collaborator)).toBe(false);
    expect(canSeeGuestNavItem('/app/guests/import', collaborator)).toBe(false);
    expect(canSeeGuestNavItem('/app/guests/export', collaborator)).toBe(false);
    expect(canSeeGuestNavItem('/app/dashboard', collaborator)).toBe(true);
  });
});
