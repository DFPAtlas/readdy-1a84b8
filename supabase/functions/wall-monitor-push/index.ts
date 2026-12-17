// Internal: called only by the database trigger notify_wall_monitor when a guest
// photo or video starts waiting for the wall monitor. Sends a push alert to every
// phone signed up with the Vowora app for that wedding (Expo push service).
//
// POST JSON { wedding_id, asset_id }  with header x-push-secret
// At most one alert per wedding every 20 seconds; the app shows the full count.
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { secureServe } from "../_shared/httpSecurity.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const THROTTLE_SECONDS = 20;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function sameSecret(a: string, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

secureServe(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const expected = Deno.env.get("WALL_MONITOR_PUSH_SECRET") ?? "";
  if (!expected || !sameSecret(req.headers.get("x-push-secret") ?? "", expected)) {
    return json({ error: "Forbidden" }, 403);
  }

  const body = await req.json().catch(() => ({}));
  const weddingId = body?.wedding_id;
  if (typeof weddingId !== "string" || !UUID.test(weddingId)) return json({ error: "Unknown wedding" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    // Claim the throttle slot atomically; if another alert went out recently, stop.
    const since = new Date(Date.now() - THROTTLE_SECONDS * 1000).toISOString();
    const { data: claimed, error: claimError } = await db.from("gallery_wall_monitor_links")
      .update({ last_push_at: new Date().toISOString() })
      .eq("wedding_id", weddingId).eq("enabled", true)
      .or(`last_push_at.is.null,last_push_at.lt.${since}`)
      .select("wedding_id");
    if (claimError) throw claimError;
    if (!claimed?.length) return json({ ok: true, skipped: "throttled" });

    const [{ data: devices }, { data: wedding }, { count }] = await Promise.all([
      db.from("gallery_wall_monitor_devices").select("push_token")
        .eq("wedding_id", weddingId).in("platform", ["expo", "ios", "android"]),
      db.from("weddings").select("title, partner_one_name, partner_two_name").eq("id", weddingId).maybeSingle(),
      db.from("gallery_assets").select("id", { count: "exact", head: true }).eq("wedding_id", weddingId)
        .or("moderation_status.in.(held,awaiting_review),and(moderation_status.eq.pending,scan_status.eq.skipped)"),
    ]);
    const tokens = (devices ?? []).map((d) => d.push_token as string)
      .filter((t) => /^Expo(nent)?PushToken\[.+\]$/.test(t));
    if (!tokens.length) return json({ ok: true, skipped: "no devices" });

    const waiting = Math.max(count ?? 1, 1);
    const names = [wedding?.partner_one_name, wedding?.partner_two_name].filter(Boolean).join(" & ");
    const weddingName = wedding?.title || names || "the wedding";
    const messages = tokens.map((to) => ({
      to,
      title: waiting === 1 ? "A photo needs checking" : `${waiting} photos or videos need checking`,
      body: `Open Vowora to post or dismiss for ${weddingName}.`,
      sound: "default",
      priority: "high",
      channelId: "wall-monitor",
      badge: waiting,
      data: { type: "wall-monitor", wedding_id: weddingId },
    }));

    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(messages),
    });
    const result = await res.json().catch(() => null) as
      { data?: { status: string; details?: { error?: string } }[] } | null;
    if (!res.ok || !result?.data) {
      console.error("wall-monitor-push: Expo push failed", res.status);
      return json({ error: "Push service unavailable" }, 502);
    }

    // Forget phones that uninstalled the app or turned alerts off for good.
    const gone = result.data
      .map((ticket, i) => (ticket.details?.error === "DeviceNotRegistered" ? tokens[i] : null))
      .filter((t): t is string => t !== null);
    if (gone.length) {
      await db.from("gallery_wall_monitor_devices").delete().eq("wedding_id", weddingId).in("push_token", gone);
    }
    return json({ ok: true, sent: tokens.length - gone.length });
  } catch (error) {
    console.error("wall-monitor-push error:", error instanceof Error ? error.message : String(error));
    return json({ error: "Could not send the alert" }, 503);
  }
});
