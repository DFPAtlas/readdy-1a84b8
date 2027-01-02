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

export type PublishedTable = { id: string; table_number: number | null; name: string | null; shape: string | null; colour: string | null; capacity: number | null; zone: string | null };
export type PublishedSeat = { id: string; seat_label: string | null; seat_number: number | null };
export type PublishedDisplayAssignment = PublishedAssignment & { table: PublishedTable; seat: PublishedSeat | null };
const stringOrNull = (v: unknown): v is string | null => v === null || typeof v === "string";
const numberOrNull = (v: unknown): v is number | null => v === null || (typeof v === "number" && Number.isFinite(v));
// V1 stored IDs only. Do not manufacture old metadata from current draft rows.
export function publishedDisplayAssignments(raw: unknown): PublishedDisplayAssignment[] | null {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (parsed?.snapshot_version !== 2) return null;
    const assignments = publishedAssignments(parsed);
    if (!assignments) return null;
    return assignments.map((assignment, index) => {
      const { table, seat } = parsed.assignments[index];
      if (!table || table.id !== assignment.table_id || !numberOrNull(table.table_number)
        || !stringOrNull(table.name) || !stringOrNull(table.shape) || !stringOrNull(table.colour)
        || !numberOrNull(table.capacity) || !stringOrNull(table.zone)) throw Error("Invalid table snapshot");
      if (assignment.seating_seat_id === null ? seat !== null :
          (!seat || seat.id !== assignment.seating_seat_id || !stringOrNull(seat.seat_label) || !numberOrNull(seat.seat_number))) throw Error("Invalid seat snapshot");
      return { ...assignment, table: { id: table.id, table_number: table.table_number, name: table.name, shape: table.shape, colour: table.colour, capacity: table.capacity, zone: table.zone },
        seat: seat ? { id: seat.id, seat_label: seat.seat_label, seat_number: seat.seat_number } : null };
    });
  } catch { return null; }
}
