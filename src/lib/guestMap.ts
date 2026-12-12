import type { GuestPortalData } from '@/hooks/useGuestPortal';
import type { LocalPlace } from '@/types/access';

type Venue = GuestPortalData['weddingVenues'][number];
export type MapLocation = Partial<Pick<LocalPlace, 'name' | 'latitude' | 'longitude' | 'address_line_1' | 'city' | 'postcode' | 'country'>>;

// Only use venues already shared with this guest by the portal loader.
export function guestVenues(data?: Pick<GuestPortalData, 'events' | 'weddingVenues'> | null) {
  const venues = new Map<string, Venue>();
  for (const venue of data?.weddingVenues ?? []) venues.set(venue.id, venue);
  for (const { venue, status, visibility } of data?.events ?? []) {
    if (visibility === 'hidden' || status === 'cancelled' || status === 'archived') continue;
    if (venue && !venues.has(venue.id)) venues.set(venue.id, venue);
  }
  return [...venues.values()];
}

export function destination(place: MapLocation) {
  const { latitude, longitude } = place;
  if (typeof latitude === 'number' && typeof longitude === 'number'
    && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) {
    return latitude + ',' + longitude;
  }
  const parts = [place.name, place.address_line_1, place.city, place.postcode].map(value => value?.trim()).filter(Boolean);
  if (!parts.length) return '';
  return [...parts, place.country?.trim()].filter(Boolean).join(', ');
}

export function mapLinks(locations: MapLocation[], key: string) {
  const query = locations.map(destination).find(Boolean);
  if (!query) return null;
  const encoded = encodeURIComponent(query);
  return {
    query,
    external: 'https://www.google.com/maps/search/?api=1&query=' + encoded,
    embed: key.trim()
      ? 'https://www.google.com/maps/embed/v1/place?key=' + encodeURIComponent(key.trim()) + '&q=' + encoded + '&zoom=13'
      : null,
  };
}
