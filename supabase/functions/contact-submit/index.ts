// Public: the vowora.uk contact form. Emails the message to the Vowora support inbox
// (CONTACT_TO, default vowora@digital-footprint.uk) with Reply-To set to the sender,
// so the support agent and a normal "Reply" both go straight back to them.
// POST JSON { name, email, subject, message, wedding_date?, consent, phone_alt (honeypot) }
// Limited to 5 messages per device per hour and 200 per hour overall.
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { edgeGuestCorsHeaders, sha256Hex } from "../_shared/guestAccess.ts";
import { secureServe } from "../_shared/httpSecurity.ts";

const SUBJECTS = ["General enquiry", "Privacy request", "Support", "Feedback", "Partnership"];
const EMAIL = /^[^\s@<>()",;]{1,64}@[^\s@<>()",;]{1,190}\.[a-z]{2,24}$/i;
const DEVICE_LIMIT = 5, GLOBAL_LIMIT = 200;

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return Array.from(value, (ch) => { const c = ch.charCodeAt(0); return (c < 32 && c !== 10) || c === 127 ? " " : ch; })
    .join("").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}

secureServe(async (req: Request) => {
  const headers = { ...edgeGuestCorsHeaders(req), "Content-Type": "application/json", "Cache-Control": "no-store" };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    // Bots fill the hidden field: pretend it worked and send nothing.
    if (typeof body.phone_alt === "string" && body.phone_alt.trim()) return reply({ ok: true });

    const name = clean(body.name, 80);
    const email = clean(body.email, 254).toLowerCase();
    const subject = SUBJECTS.includes(body.subject) ? body.subject as string : "General enquiry";
    const message = clean(body.message, 5000);
    const weddingDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.wedding_date || "")) ? String(body.wedding_date) : "";
    if (name.length < 2) return reply({ error: "Please tell us your name." }, 400);
    if (!EMAIL.test(email)) return reply({ error: "Please enter a valid email address." }, 400);
    if (message.length < 10) return reply({ error: "Please add a little more detail to your message." }, 400);
    if (body.consent !== true && body.consent !== "on" && body.consent !== "true") {
      return reply({ error: "Please tick the box so we can use your details to reply." }, 400);
    }

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const fingerprint = await sha256Hex(`${ip}:${(req.headers.get("user-agent") || "").slice(0, 64)}`);
    const since = new Date(Date.now() - 3600_000).toISOString();
    const [{ count: mine }, { count: all }] = await Promise.all([
      db.from("contact_form_activity").select("id", { count: "exact", head: true }).eq("fingerprint", fingerprint).gte("created_at", since),
      db.from("contact_form_activity").select("id", { count: "exact", head: true }).gte("created_at", since),
    ]);
    if ((mine ?? 0) >= DEVICE_LIMIT || (all ?? 0) >= GLOBAL_LIMIT) {
      return reply({ error: "You've sent a few messages already. Please try again in an hour, or email vowora@digital-footprint.uk." }, 429);
    }

    const apiKey = Deno.env.get("RESEND_API_KEY"), domain = Deno.env.get("RESEND_FROM_DOMAIN");
    const to = Deno.env.get("CONTACT_TO") || "vowora@digital-footprint.uk";
    if (!apiKey || !domain) return reply({ error: "Messages can't be sent right now. Please email vowora@digital-footprint.uk." }, 503);

    const tag = subject === "Privacy request" ? "[Contact][PRIVACY REQUEST]" : "[Contact]";
    const text = [
      `New message from the vowora.uk contact form`, "",
      `Name: ${name}`, `Email: ${email}`, `Topic: ${subject}`,
      weddingDate ? `Wedding date: ${weddingDate}` : "", "",
      message, "",
      "Reply to this email to answer them directly.",
    ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        from: `Vowora contact form <noreply@${domain}>`, to: [to], reply_to: `${name.replace(/[<>"]/g, "")} <${email}>`,
        subject: `${tag} ${subject}: ${name}`.slice(0, 150), text,
      }),
    });
    await db.from("contact_form_activity").insert({ fingerprint, outcome: res.ok ? "sent" : "failed" });
    if (!res.ok) {
      console.error("contact-submit email:", res.status, (await res.text()).slice(0, 300));
      return reply({ error: "Your message couldn't be sent. Please try again, or email vowora@digital-footprint.uk." }, 502);
    }
    return reply({ ok: true });
  } catch (err) {
    console.error("contact-submit error:", err instanceof Error ? err.message : String(err));
    return reply({ error: "Something went wrong. Please try again." }, 500);
  }
});
