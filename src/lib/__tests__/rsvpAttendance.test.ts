import { describe, expect, it } from 'vitest';
import { normalizeRsvpAttendance } from '../../../supabase/functions/_shared/rsvpAttendance.ts';

describe('RSVP event attendance', () => {
  const cleared = {
    ceremony_attending: false, reception_attending: false, evening_attending: false,
    welcome_attending: false, day_after_attending: false, event_responses: [],
  };

  it('clears defaults even when older clients omit optional flags', () => {
    expect(normalizeRsvpAttendance({
      response_status: 'not_attending', ceremony_attending: true,
      reception_attending: true, evening_attending: true,
    })).toEqual({ response_status: 'not_attending', ...cleared });
  });

  it('clears a previous acceptance without changing other guests or the form', () => {
    const yes = {
      response_status: 'attending', ceremony_attending: true, reception_attending: true,
      evening_attending: true, welcome_attending: true, day_after_attending: true,
      event_responses: [{ event_id: 'welcome', attendance_status: 'attending' }],
      message_to_couple: 'Best wishes',
    };
    const no = { ...yes, response_status: 'not_attending' };
    const [declined, other] = [no, yes].map(normalizeRsvpAttendance);
    expect(declined).toEqual({ ...no, ...cleared });
    expect(other).toEqual(yes);
    expect(no.event_responses).toHaveLength(1);
    const amended = { ...declined, response_status: 'attending', reception_attending: true };
    expect(normalizeRsvpAttendance(amended)).toEqual(amended);
  });

  it('preserves tentative and pending choices', () => {
    for (const response_status of ['maybe', 'pending']) {
      const choice = { response_status, ceremony_attending: true };
      expect(normalizeRsvpAttendance(choice)).toEqual(choice);
    }
  });
});
