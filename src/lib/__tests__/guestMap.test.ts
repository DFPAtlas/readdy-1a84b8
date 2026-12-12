import { describe, expect, it } from 'vitest';
import { destination, guestVenues, mapLinks } from '../guestMap';
import type { WeddingEvent } from '@/types/access';

describe('guest map', () => {
  it('omits an empty map even with a key', () => {
    expect(mapLinks([], 'test')).toBeNull();
    expect(mapLinks([{ name: ' ', country: 'UK' }], 'test')).toBeNull();
  });
  it('supports directions without embedding or requiring a key', () => {
    const links = mapLinks([{ name: 'Rose & Ivy', postcode: 'AL1 1AA' }], ' ');
    expect(links?.embed).toBeNull();
    expect(new URL(links!.external).searchParams.get('query')).toBe('Rose & Ivy, AL1 1AA');
  });
  it('accepts zero coordinates and falls back for out-of-range values', () => {
    const links = mapLinks([{ latitude: 51.48, longitude: 0 }], 'test');
    expect(new URL(links!.embed!).searchParams.get('q')).toBe('51.48,0');
    expect(destination({ latitude: 91, longitude: 0, name: 'Hall' })).toBe('Hall');
  });
  it('uses only shared venues and removes repeated event locations', () => {
    const venue = { id: 'one', name: 'Rose Hall' };
    const event: WeddingEvent = { id: 'e', wedding_id: 'w', event_type: 'ceremony', name: 'Ceremony',
      visibility: 'invitation_holders', status: 'active', venue };
    expect(guestVenues({ weddingVenues: [], events: [event, event,
      { ...event, visibility: 'hidden', venue: { id: 'two', name: 'Hidden' } },
      { ...event, status: 'cancelled', venue: { id: 'three', name: 'Cancelled' } },
    ] })).toEqual([venue]);
    expect(guestVenues({ weddingVenues: [venue], events: [event] })).toEqual([venue]);
  });
});
