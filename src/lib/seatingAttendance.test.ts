import { describe, expect, it } from 'vitest';
import { countEligibleSeating, countInvalidSeatingAssignments } from './seatingAttendance';

describe('RSVP-aware seating', () => {
  it('counts only unique eligible guests and does not count a declined guest or duplicate', () => {
    const assigned = [{ guest_id: 'robin' }, { guest_id: 'guest-a' }, { guest_id: 'guest-a' }, { guest_id: 'archived' }];
    expect(countEligibleSeating([{ id: 'guest-a' }, { id: 'guest-b' }], assigned)).toEqual({ seated: 1, unseated: 1 });
    expect(countEligibleSeating([{ id: 'robin' }, { id: 'guest-a' }, { id: 'guest-b' }], assigned)).toEqual({ seated: 2, unseated: 1 });
    expect(countEligibleSeating([], assigned)).toEqual({ seated: 0, unseated: 0 });
  });
  it('blocks declined, missing/inactive guests and missing/archived tables, but allows an accepted or pending guest', () => {
    const guests = [{ id: 'robin', rsvp_status: 'declined' }, { id: 'guest-a', rsvp_status: 'accepted' }, { id: 'guest-b', rsvp_status: 'pending' }];
    const tables = [{ id: 'table-a' }];
    const assignments = [{ guest_id: 'robin', table_id: 'table-a' }, { guest_id: 'archived', table_id: 'table-a' }, { guest_id: 'guest-a', table_id: 'archived-table' }, { guest_id: 'guest-b', table_id: 'table-a' }];
    expect(countInvalidSeatingAssignments(guests, tables, assignments)).toBe(3);
    expect(countInvalidSeatingAssignments([{ ...guests[0], rsvp_status: 'accepted' }, ...guests.slice(1)], tables, assignments)).toBe(2);
    expect(countInvalidSeatingAssignments(guests, tables, [assignments[3]])).toBe(0);
  });
});
