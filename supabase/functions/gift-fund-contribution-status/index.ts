import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { sha256Hex, validGuestSessionSecret } from "../_shared/guestAccess.ts";
import {
  giftContributionOutcome,
  validContributionId,
} from "../_shared/giftContributionStatus.ts";
import { secureServe } from "../_shared/httpSecurity.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "private, no-store, no-cache, max-age=0",
};

const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 30;
const rateStore = new Map<string, { count: number; resetAt: number }>();

async function fingerprint(req: Request): Promise<string> {
  const ip = req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const ua = req.headers.get("user-agent") || "unknown";
  return await sha256Hex(`${ip}:${ua.slice(0, 64)}`);
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = rateStore.get(key);
  if (!entry || now > entry.resetAt) {
    rateStore.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_REQUESTS_PER_WINDOW) return false;
  entry.count++;
  return true;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

secureServe(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }

  if (!checkRateLimit(await fingerprint(req))) {
    return json({ error: "rate_limited" }, 429);
  }

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? Deno.env.get("VITE_PUBLIC_SUPABASE_URL"))!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  try {
    const body = await req.json();
    const contributionId = body?.contribution_id;
    const sessionSecret = body?.session_hash;

    if (!validContributionId(contributionId)) {
      return json({ found: false, outcome: "unknown" }, 400);
    }

    const { data: contribution, error } = await supabase
      .from("gift_fund_contributions")
      .select("id, wedding_id, payment_status")
      .eq("id", contributionId)
      .maybeSingle();

    if (error) {
      console.error("gift-fund-contribution-status lookup failed");
      return json({ error: "unavailable" }, 503);
    }
    if (!contribution) {
      return json({ found: false, outcome: "unknown" });
    }

    // The success URL carries the contribution id after Stripe Checkout. When a
    // guest session is present, keep the lookup inside that wedding.
    if (validGuestSessionSecret(sessionSecret)) {
      const { data: session } = await supabase
        .from("guest_access_sessions")
        .select("wedding_id, expires_at, status")
        .eq("session_hash", await sha256Hex(sessionSecret))
        .eq("status", "active")
        .maybeSingle();

      if (
        session &&
        session.expires_at &&
        new Date(session.expires_at) > new Date() &&
        session.wedding_id !== contribution.wedding_id
      ) {
        return json({ found: false, outcome: "unknown" });
      }
    }

    return json({
      found: true,
      payment_status: contribution.payment_status || "pending",
      outcome: giftContributionOutcome(contribution.payment_status),
    });
  } catch (err) {
    console.error("gift-fund-contribution-status error:", err);
    return json({ error: "unavailable" }, 500);
  }
});
