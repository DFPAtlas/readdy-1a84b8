// Pure validation used by the guest RSVP edge function.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statuses = ["attending", "not_attending", "maybe", "pending"];
export function validRsvpGuestIds(payload: unknown): string[] | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const entries = Object.entries(payload);
  if (!entries.length || entries.length > 50) return null;
  for (const [id, value] of entries) {
    if (!UUID.test(id) || !value || typeof value !== "object" || Array.isArray(value)) return null;
    const r = value as Record<string, unknown>;
    if (!statuses.includes(String(r.response_status))) return null;
    if (r.children_attending_count !== undefined && (!Number.isInteger(r.children_attending_count) || Number(r.children_attending_count) < 0)) return null;
    if (r.event_responses !== undefined) {
      if (!Array.isArray(r.event_responses) || r.event_responses.length > 100 || r.event_responses.some(e => !e || typeof e !== "object" || !UUID.test(String(e.event_id)) || !statuses.includes(e.attendance_status))) return null;
    }
    if (r.custom_answers !== undefined && !Array.isArray(r.custom_answers)) return null;
  }
  return entries.map(([id]) => id);
}
const flags: Record<string,string> = {ceremony:"ceremony_included",reception:"reception_included",evening:"evening_included",welcome:"welcome_event_included",day_after:"day_after_event_included"};
export function permittedRsvpEvent(event: Record<string,unknown>, recipient: Record<string,unknown>, audiences: Array<Record<string,unknown>>, invitation: string, guest: string, household: unknown, now: number): boolean {
  if (!["published","active"].includes(String(event.status))) return false;
  if (!["public","invitation_holders","included_guests","reveal_on_date"].includes(String(event.visibility))) return false;
  if (event.visibility === "reveal_on_date" && (!event.reveal_at || !(Date.parse(String(event.reveal_at)) <= now))) return false;
  const match = audiences.some(a => (a.audience_type === "invitation" && a.invitation_id === invitation) || (a.audience_type === "guest" && a.guest_id === guest) || (a.audience_type === "household" && !!household && a.household_id === household));
  if (audiences.length && !match) return false;
  const flag = flags[String(event.event_type)];
  return flag ? recipient[flag] === true : match;
}
