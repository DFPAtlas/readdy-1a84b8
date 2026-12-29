import type { WeddingPermissions } from '@/types/membership';

type GuestToolPermissions = Pick<
  WeddingPermissions,
  'canManageGuests' | 'canViewGuestContactDetails' | 'canExportPrivateData'
>;

/** Guest list, detail, households, tags and import show contact and RSVP details. */
export function canAccessGuestDirectory(
  permissions: GuestToolPermissions | null | undefined,
): boolean {
  return Boolean(permissions?.canManageGuests && permissions?.canViewGuestContactDetails);
}

/** Guest CSV export is private wedding data, matching WorkspaceExports. */
export function canExportGuestCsv(
  permissions: GuestToolPermissions | null | undefined,
): boolean {
  return Boolean(permissions?.canExportPrivateData);
}

export function canSeeGuestNavItem(
  href: string,
  permissions: GuestToolPermissions | null | undefined,
): boolean {
  if (href === '/app/guests/export') return canExportGuestCsv(permissions);
  if (href === '/app/guests' || href.startsWith('/app/guests/')) {
    return canAccessGuestDirectory(permissions);
  }
  return true;
}
