import { describe, expect, it } from 'vitest';
import { createRsvpRequestGuard } from './rsvpRequestGuard';

describe('RSVP page retry protection', () => {
  it('blocks overlapping final or draft requests synchronously', () => {
    const guard = createRsvpRequestGuard();
    expect(guard.acquire()).toBe(true);
    expect(guard.acquire()).toBe(false);
    guard.release();
    expect(guard.acquire()).toBe(true);
  });
  it('retains the key for identical retries after an ambiguous response', () => {
    let next = 0;
    const guard = createRsvpRequestGuard(() => String(++next));
    guard.acquire();
    const first = guard.keyFor('guest-a', 'fingerprint-a');
    guard.release();
    guard.acquire();
    expect(guard.keyFor('guest-a', 'fingerprint-a')).toBe(first);
    expect(guard.keyFor('guest-b', 'fingerprint-a')).not.toBe(first);
    expect(guard.keyFor('guest-a', 'fingerprint-b')).not.toBe(first);
  });
  it('creates a fresh key after acknowledged success', () => {
    let next = 0;
    const guard = createRsvpRequestGuard(() => String(++next));
    const first = guard.keyFor('guest-a', 'fingerprint-a');
    guard.complete('guest-a');
    expect(guard.keyFor('guest-a', 'fingerprint-a')).not.toBe(first);
  });
});
