import { validRsvpGuestIds } from "../_shared/rsvpGuards.ts";
import { normalizeRsvpAttendance } from "../_shared/rsvpAttendance.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { edgeGuestCorsHeaders, resolveGuestCorsOrigin, sha256Hex, validGuestSessionSecret } from "../_shared/guestAccess.ts";
import { secureServe } from "../_shared/httpSecurity.ts";



// ── Rate limiting ──
const RATE_WINDOW_MS = 60_000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 10;
const rateStore = new Map<string, { count: number; resetAt: number }>();



async function buildFingerprint(req: Request): Promise<string> {
  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ua = req.headers.get("user-agent") || "unknown";
  return await sha256Hex(`${ip}:${ua.slice(0, 64)}`);
}

function checkRateLimit(fp: string): boolean {
  const now = Date.now();
  const entry = rateStore.get(fp);
  if (!entry || now > entry.resetAt) {
    rateStore.set(fp, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_REQUESTS_PER_WINDOW) return false;
  entry.count++;
  return true;
}

// Clean up old rate entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateStore) { if (now > v.resetAt) rateStore.delete(k); }
}, 300_000);

interface RsvpEventPayload {
  event_id: string;
  attendance_status: 'attending' | 'not_attending' | 'maybe' | 'pending';
  meal_option_id?: string;
}

interface StructuredDietary {
  preference?: string | null;
  preference_other?: string | null;
  allergies?: string[];
  allergy_other?: string | null;
  allergy_severity?: string | null;
  cross_contamination_concern?: boolean;
  additional_notes?: string | null;
}

interface StructuredAccessibility {
  step_free_access?: boolean;
  wheelchair_space?: boolean;
  accessible_toilet?: boolean;
  carer_attending?: boolean;
  hearing_support?: boolean;
  visual_support?: boolean;
  quiet_area?: boolean;
  seating_support?: boolean;
  mobility_transport?: boolean;
  other_notes?: string | null;
}

interface GuestRsvpPayload {
  response_status: 'attending' | 'not_attending' | 'maybe' | 'pending';
  ceremony_attending?: boolean;
  reception_attending?: boolean;
  evening_attending?: boolean;
  welcome_attending?: boolean;
  day_after_attending?: boolean;
  event_responses?: RsvpEventPayload[];
  plus_one_confirmed?: boolean;
  plus_one_name?: string | null;
  children_attending_count?: number;
  children_names?: string | null;
  meal_choice?: string | null;
  dietary_requirements?: string | null;
  allergy_notes?: string | null;
  accessibility_notes?: string | null;
  structured_dietary?: StructuredDietary;
  structured_accessibility?: StructuredAccessibility;
  transport_status?: string | null;
  accommodation_status?: string | null;
  song_request?: string | null;
  message_to_couple?: string | null;
  custom_answers?: Array<{
    question_key: string;
    question_label: string;
    answer: string;
    answer_type: string;
  }>;
}

interface RsvpSubmissionPayload {
  session_hash: string;
  idempotency_key?: string;
  guest_responses: Record<string, GuestRsvpPayload>;
  save_draft?: boolean;
}

secureServe(async (req: Request) => {
  const corsHeaders = edgeGuestCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") return new Response(null, { status: 405, headers: corsHeaders });
  const fingerprint = await buildFingerprint(req);
  if (!checkRateLimit(fingerprint)) {
    return new Response(
      JSON.stringify({ success: false, error: "Too many requests. Please wait a moment and try again." }),
      { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  try {
    const body: RsvpSubmissionPayload = await req.json();
    const { session_hash, guest_responses, save_draft, idempotency_key } = body;

    const reject = (error: string, status = 400) => new Response(JSON.stringify({ success: false, error }), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const guestIds = validRsvpGuestIds(guest_responses);
    if (!guestIds || (save_draft !== undefined && typeof save_draft !== "boolean")) return reject("Invalid RSVP request.");

    if (!validGuestSessionSecret(session_hash)) return reject("Invalid session.");
    // Normalise UUID spelling and reject duplicate keys before casting to SQL UUID.
    const ids = guestIds.map(id => id.toLowerCase());
    if (new Set(ids).size !== ids.length) return reject("Duplicate guest.");
    const requestKey = typeof idempotency_key === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idempotency_key)
      ? idempotency_key.toLowerCase() : null;
    if ((!save_draft || idempotency_key !== undefined) && !requestKey) return reject("Please reload the RSVP form and submit again.");
    const normalised: Record<string, GuestRsvpPayload> = {};
    for (const [index, id] of guestIds.entries()) {
      const rsvp = normalizeRsvpAttendance(guest_responses[id]);
      // Retain the existing human-readable structured requirements without
      // separate database updates. The RPC owns all authorisation and writes.
      const sd = rsvp.structured_dietary;
      if (sd) {
        const parts: string[] = [];
        if (sd.preference) parts.push(`Preference: ${sd.preference}${sd.preference_other ? ` (${sd.preference_other})` : ""}`);
        if (sd.allergies?.length) parts.push(`Allergies: ${[...sd.allergies, sd.allergy_other].filter(Boolean).join(", ")}`);
        if (sd.allergy_severity) parts.push(`Severity: ${sd.allergy_severity}`);
        if (sd.cross_contamination_concern) parts.push("Cross-contamination concern");
        if (sd.additional_notes) parts.push(sd.additional_notes);
        if (parts.length) rsvp.dietary_requirements = parts.join("; ");
      }
      const sa = rsvp.structured_accessibility;
      if (sa) {
        const parts: string[] = [];
        if (sa.step_free_access) parts.push("Step-free access");
        if (sa.wheelchair_space) parts.push("Wheelchair space");
        if (sa.accessible_toilet) parts.push("Accessible toilet");
        if (sa.carer_attending) parts.push("Carer attending");
        if (sa.hearing_support) parts.push("Hearing support");
        if (sa.visual_support) parts.push("Visual support");
        if (sa.quiet_area) parts.push("Quiet area preferred");
        if (sa.seating_support) parts.push("Seating support");
        if (sa.mobility_transport) parts.push("Mobility/transport assistance");
        if (sa.other_notes) parts.push(sa.other_notes);
        if (parts.length) rsvp.accessibility_notes = parts.join("; ");
      }
      normalised[ids[index]] = rsvp;
    }
    const { data, error } = await supabase.rpc("commit_guest_rsvp", {
      p_session_hash: await sha256Hex(session_hash),
      p_request_key: requestKey,
      p_submitter: ids[0],
      p_guest_responses: normalised,
      p_save_draft: save_draft ?? false,
    });
    if (error) {
      const errors: Record<string, [number, string]> = {
        RSVP_INVALID: [400, "Invalid RSVP request."],
        RSVP_SESSION: [401, "Your session or invitation link is no longer valid."],
        RSVP_FORBIDDEN: [403, "Guest is not authorised for this invitation."],
        RSVP_EVENT_FORBIDDEN: [403, "You are not invited to that event."],
        RSVP_KEY_CONFLICT: [409, "This request key was used for a different response. Reload before submitting again."],
        RSVP_LEGACY_RETRY: [409, "This request was already attempted. Reload your response before submitting again."],
        RSVP_CLOSED: [400, "RSVPs are not currently open."],
        RSVP_HOUSEHOLD: [400, "Household responses are disabled."],
        RSVP_DEADLINE: [400, "The RSVP deadline has passed. Please contact the couple directly."],
        RSVP_UPDATES_DISABLED: [409, "RSVP changes are disabled."],
        RSVP_DRAFT_AFTER_FINAL: [409, "Your RSVP is already submitted. Submit an amendment instead of saving a draft."],
        RSVP_QUESTIONS_LOCKED: [409, "RSVP questions are locked."],
        RSVP_EVENT_REQUIRED: [400, "Please select at least one event."],
        RSVP_PLUS_ONE: [400, "Please check your approved plus-one details."],
        RSVP_CHILDREN: [400, "Please check your approved number of children."],
        RSVP_MEAL: [400, "Please select a valid meal option."],
      };
      const mapped = errors[error.message];
      if (mapped) return reject(mapped[1], mapped[0]);
      if (error.code?.startsWith("22")) return reject("Invalid RSVP request.");
      if (error.code === "40001" || error.code === "40P01") return reject("Please try again using the same response.", 409);
      // Do not log database detail, which may contain guest information.
      console.error("commit_guest_rsvp failed:", error.code);
      return reject("Something went wrong. Please try again.", 500);
    }
    if (!data?.success) return reject("Something went wrong. Please try again.", 500);
    return new Response(JSON.stringify(data), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("submit-rsvp request failed", err instanceof Error ? err.name : "unknown");
    return new Response(
      JSON.stringify({ success: false, error: "Something went wrong. Please try again." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
}, { resolveCorsOrigin: resolveGuestCorsOrigin });
