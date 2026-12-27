import { Webhook } from "npm:svix@1.99.1";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { secureServe } from "../_shared/httpSecurity.ts";
const allowed = new Set(["email.delivered", "email.bounced", "email.complained", "email.failed"]);
secureServe(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("VOWORA_DELIVERY_RELAY_SECRET");
  if (!secret) return new Response("Not configured", { status: 503 });
  const id = req.headers.get("svix-id") || "";
  if (!/^dfp_msg_[A-Za-z0-9_-]{1,120}$/.test(id)) return new Response("Invalid event", { status: 400 });
  const raw = await req.text();
  if (raw.length > 2048) return new Response("Payload too large", { status: 413 });
  let event: { type?: unknown; data?: { email_id?: unknown } };
  try {
    event = new Webhook(secret).verify(raw, {
      "svix-id": id, "svix-timestamp": req.headers.get("svix-timestamp") || "",
      "svix-signature": req.headers.get("svix-signature") || "",
    }) as typeof event;
  } catch {
    return new Response("Invalid signature", { status: 401 });
  }
  const emailId = event?.data?.email_id;
  if (typeof event?.type !== "string" || !allowed.has(event.type) || typeof emailId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(emailId)) {
    return new Response("Invalid event", { status: 400 });
  }
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    // Scope ST-01 to direct invitations only. An unrelated event must not be written.
    const { data, error } = await db.from("invitations").select("id")
      .eq("resend_email_id", emailId).eq("status", "sent").limit(1);
    if (error) throw error;
    if (!data?.length) return new Response(null, { status: 204 });
    await db.rpc("apply_email_delivery_event", {
      p_event_id: id, p_email_id: emailId, p_type: event.type, p_reason: event.type,
    }).throwOnError();
    return new Response(null, { status: 204 });
  } catch {
    return new Response("Retry later", { status: 503 });
  }
}, { cors: false });
