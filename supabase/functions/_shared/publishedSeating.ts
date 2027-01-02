// Read only the assignment IDs recorded by the publication RPC, never draft rows.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type PublishedAssignment = { guest_id: string; table_id: string; seating_seat_id: string | null };
export function publishedAssignments(raw: unknown): PublishedAssignment[] | null {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!parsed || parsed.action !== "publish" || !Array.isArray(parsed.assignments)) return null;
    const seen = new Set<string>(), seats = new Set<string>(), result: PublishedAssignment[] = [];
    for (const r of parsed.assignments) {
      if (!r || !uuid.test(r.guest_id) || !uuid.test(r.table_id) || (r.seat_id !== null && !uuid.test(r.seat_id)) || seen.has(r.guest_id) || (r.seat_id && seats.has(r.seat_id))) return null;
      seen.add(r.guest_id); if (r.seat_id) seats.add(r.seat_id);
      result.push({guest_id:r.guest_id,table_id:r.table_id,seating_seat_id:r.seat_id});
    }
    return result;
  } catch { return null; }
}
