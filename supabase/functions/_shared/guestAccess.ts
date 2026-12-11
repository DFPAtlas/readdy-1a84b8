/** Guest credentials are bearer secrets. Database columns named session_hash store only SHA-256 digests. */
export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export function newGuestSessionSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export function validGuestSessionSecret(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

export function guestCorsHeaders(
  origin: string | null,
  configured = "",
  local = false,
): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, x-idempotency-key",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "private, no-store, no-cache, max-age=0",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
  };
  if (origin && isGuestOriginAllowed(origin, configured, local))
    headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

const PRODUCTION_ORIGINS = ["https://vowora.uk", "https://www.vowora.uk"];

function isGuestOriginAllowed(origin: string, configured: string, local: boolean): boolean {
  if (PRODUCTION_ORIGINS.includes(origin)) return true;
  if (!configured.split(",").some((value) => value.trim() === origin)) return false;

  try {
    const url = new URL(origin);
    if (url.origin !== origin) return false;

    const host = url.hostname.replace(/\.$/, "");
    const localHost = host === "localhost" || host.endsWith(".localhost") ||
      host.startsWith("127.") && /^127\.\d+\.\d+\.\d+$/.test(host) ||
      host === "0.0.0.0" || host === "[::]" || host === "[::1]" ||
      host.startsWith("[::ffff:7f");
    if (localHost) return local && (url.protocol === "http:" || url.protocol === "https:");
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

function guestCorsConfig(): { configured: string; local: boolean } {
  const deno = (globalThis as typeof globalThis & {
    Deno?: { env: { get(name: string): string | undefined } };
  }).Deno;
  const env = (name: string) => {
    try {
      return deno?.env.get(name);
    } catch {
      return undefined;
    }
  };

  const configured = [env("GUEST_ALLOWED_ORIGINS"), env("ALLOWED_ORIGINS")].join(",");
  const isDevelopment = ["development", "local"].includes(env("ENVIRONMENT") ?? "");
  const localFlag = env("ALLOW_LOCAL_ORIGINS");
  return { configured, local: isDevelopment && (localFlag === undefined || localFlag === "true") };
}

export function resolveGuestCorsOrigin(origin: string | null): string | null {
  const { configured, local } = guestCorsConfig();
  return origin && isGuestOriginAllowed(origin, configured, local) ? origin : null;
}

export function edgeGuestCorsHeaders(req: Request): Record<string, string> {
  const { configured, local } = guestCorsConfig();
  return guestCorsHeaders(req.headers.get("origin"), configured, local);
}
