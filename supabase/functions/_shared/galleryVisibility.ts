/**
 * Which gallery albums and photos a guest may see (guest-portal-loader).
 * Kept free of Deno APIs so the same rules are unit tested in the app.
 * Anything unclear stays hidden.
 */

export interface GuestAlbum {
  id: string;
  is_published?: boolean | null;
  publication_status?: string | null;
  publish_at?: string | null;
  archived_at?: string | null;
  visibility?: string | null;
  reveal_at?: string | null;
}

export interface AlbumAudience {
  album_id: string;
  audience_type?: string | null;
  invitation_id?: string | null;
  guest_id?: string | null;
  household_id?: string | null;
}

export interface GalleryViewer {
  invitationId: string;
  guestIds: string[];
  householdIds: string[];
}

/** is_published is the couple's "Published" switch. publication_status is optional and can only restrict it further. */
function isAlbumLive(album: GuestAlbum, now: Date): boolean {
  if (album.is_published !== true || album.archived_at) return false;
  if (album.publish_at && new Date(album.publish_at) > now) return false;
  const status = album.publication_status || "published";
  return status === "published" || (status === "scheduled" && !!(album.publish_at || album.reveal_at));
}

export function canViewAlbum(album: GuestAlbum, audiences: AlbumAudience[], viewer: GalleryViewer, now = new Date()): boolean {
  if (!isAlbumLive(album, now)) return false;
  if (album.reveal_at && new Date(album.reveal_at) > now) return false;
  const visibility = album.visibility || "all_guests";
  if (visibility === "all_guests") return true;
  if (visibility === "hidden") return false;
  if (visibility === "hidden_until_date") return !!album.reveal_at;
  return audiences.some((a) => a.album_id === album.id && (
    (a.audience_type === "invitation" && a.invitation_id === viewer.invitationId)
    || (a.audience_type === "guest" && !!a.guest_id && viewer.guestIds.includes(a.guest_id))
    || (a.audience_type === "household" && !!a.household_id && viewer.householdIds.includes(a.household_id))
  ));
}

/** Rejecting or hiding a photo leaves publication_status as "published", so approval is always required too. */
export function isAssetVisibleToGuests(asset: { moderation_status?: string | null; publication_status?: string | null }): boolean {
  return asset.moderation_status === "approved" && (asset.publication_status || "published") === "published";
}
