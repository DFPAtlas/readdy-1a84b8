/** Seating progress counts people, not assignment rows. Guests can decline after being seated. */
export function countEligibleSeating(
  eligibleGuests: ReadonlyArray<{ id: string }>,
  assignments: ReadonlyArray<{ guest_id: string }>,
) {
  const eligibleIds = new Set(eligibleGuests.map(guest => guest.id));
  const seatedIds = new Set(assignments.filter(a => eligibleIds.has(a.guest_id)).map(a => a.guest_id));
  return { seated: seatedIds.size, unseated: eligibleIds.size - seatedIds.size };
}

/** Mirrors the publication RPC's guest and table scope checks; the server remains authoritative. */
export function countInvalidSeatingAssignments(
  activeGuests: ReadonlyArray<{ id: string; rsvp_status: string | null }>,
  activeTables: ReadonlyArray<{ id: string }>,
  assignments: ReadonlyArray<{ guest_id: string; table_id: string }>,
) {
  const permittedGuestIds = new Set(activeGuests.filter(g => g.rsvp_status !== 'declined').map(g => g.id));
  const tableIds = new Set(activeTables.map(t => t.id));
  return assignments.filter(a => !permittedGuestIds.has(a.guest_id) || !tableIds.has(a.table_id)).length;
}
