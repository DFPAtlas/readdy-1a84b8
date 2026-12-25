import { describe, expect, it } from 'vitest';
import { canViewAlbum, isAssetVisibleToGuests, type AlbumAudience, type GuestAlbum } from '../../../supabase/functions/_shared/galleryVisibility';

const viewer = { invitationId: 'inv1', guestIds: ['g1'], householdIds: ['h1'] };
const now = new Date('2027-01-01T00:00:00Z');
const past = '2026-12-01T00:00:00Z';
const future = '2027-02-01T00:00:00Z';
// What the couple's album screen saves: only the "Published" switch.
const album = (over: Partial<GuestAlbum> = {}): GuestAlbum => ({
  id: 'a1', is_published: true, publication_status: null, visibility: null, publish_at: null, reveal_at: null, archived_at: null, ...over,
});
const sees = (over: Partial<GuestAlbum> = {}, audiences: AlbumAudience[] = []) => canViewAlbum(album(over), audiences, viewer, now);

describe('canViewAlbum', () => {
  it('shows an album the couple published', () => {
    expect(sees()).toBe(true);
    expect(sees({ publication_status: 'published', visibility: 'all_guests' })).toBe(true);
  });

  it('hides an album the couple switched off, whatever its other status says', () => {
    expect(sees({ is_published: false })).toBe(false);
    expect(sees({ is_published: null })).toBe(false);
    expect(sees({ is_published: false, publication_status: 'published' })).toBe(false);
  });

  it('hides archived, draft and unknown states', () => {
    expect(sees({ archived_at: past })).toBe(false);
    for (const publication_status of ['draft', 'hidden', 'archived', 'something-new']) expect(sees({ publication_status })).toBe(false);
  });

  it('waits for publish and reveal dates', () => {
    expect(sees({ publish_at: future })).toBe(false);
    expect(sees({ publish_at: past })).toBe(true);
    expect(sees({ reveal_at: future })).toBe(false);
    expect(sees({ publication_status: 'scheduled' })).toBe(false);
    expect(sees({ publication_status: 'scheduled', publish_at: future })).toBe(false);
    expect(sees({ publication_status: 'scheduled', publish_at: past })).toBe(true);
    expect(sees({ visibility: 'hidden_until_date' })).toBe(false);
    expect(sees({ visibility: 'hidden_until_date', reveal_at: future })).toBe(false);
    expect(sees({ visibility: 'hidden_until_date', reveal_at: past })).toBe(true);
  });

  it('limits restricted albums to the chosen audience, and to nobody when none is chosen', () => {
    const visibility = 'selected_guests';
    expect(sees({ visibility: 'hidden' })).toBe(false);
    expect(sees({ visibility })).toBe(false);
    expect(sees({ visibility }, [{ album_id: 'a1', audience_type: 'invitation', invitation_id: 'inv1' }])).toBe(true);
    expect(sees({ visibility }, [{ album_id: 'a1', audience_type: 'guest', guest_id: 'g1' }])).toBe(true);
    expect(sees({ visibility }, [{ album_id: 'a1', audience_type: 'household', household_id: 'h1' }])).toBe(true);
    expect(sees({ visibility }, [{ album_id: 'a1', audience_type: 'guest', guest_id: 'g2' }])).toBe(false);
    expect(sees({ visibility }, [{ album_id: 'other', audience_type: 'guest', guest_id: 'g1' }])).toBe(false);
  });
});

describe('isAssetVisibleToGuests', () => {
  it('shows approved photos', () => {
    expect(isAssetVisibleToGuests({ moderation_status: 'approved', publication_status: 'published' })).toBe(true);
    expect(isAssetVisibleToGuests({ moderation_status: 'approved', publication_status: null })).toBe(true);
  });

  it('hides a photo rejected or hidden after it was published', () => {
    for (const moderation_status of ['rejected', 'hidden', 'removed', 'held', 'pending', 'awaiting_review', null]) {
      expect(isAssetVisibleToGuests({ moderation_status, publication_status: 'published' })).toBe(false);
    }
  });

  it('hides approved photos that are still drafts', () => {
    expect(isAssetVisibleToGuests({ moderation_status: 'approved', publication_status: 'draft' })).toBe(false);
  });
});
