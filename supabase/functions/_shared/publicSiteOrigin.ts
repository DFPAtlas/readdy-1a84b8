// Only HTTP(S) origins are valid for public links and hosted checkout redirects.

/** Vite's local dev server in this repository. */
export const LOCAL_DEV_SITE_ORIGIN = "http://localhost:3000";

export class PublicSiteOriginError extends Error {
  constructor(message = "PUBLIC_SITE_URL is not configured.") {
    super(message);
    this.name = "PublicSiteOriginError";
  }
}

export function isPublicSiteOriginError(error: unknown): error is PublicSiteOriginError {
  return error instanceof PublicSiteOriginError ||
    (typeof error === "object" && error !== null && (error as { name?: string }).name === "PublicSiteOriginError");
}

function parseHttpOrigin(configured: string | undefined): string | null {
  const trimmed = configured?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) {
      return url.origin;
    }
  } catch {
    /* unusable */
  }
  return null;
}

export function isLocalSiteEnvironment(environment: string | undefined): boolean {
  return environment === "development" || environment === "local";
}

/**
 * Resolve the public site origin from PUBLIC_SITE_URL (or SITE_URL).
 * Production refuses a missing or unusable value.
 * Local and development environments may use the Vite origin when the URL is unset.
 */
export function resolvePublicSiteOrigin(
  configured: string | undefined,
  environment?: string,
): string {
  const origin = parseHttpOrigin(configured);
  if (origin) return origin;
  if (isLocalSiteEnvironment(environment) && !configured?.trim()) {
    return LOCAL_DEV_SITE_ORIGIN;
  }
  throw new PublicSiteOriginError(
    configured?.trim()
      ? "PUBLIC_SITE_URL is not a usable HTTP(S) origin."
      : "PUBLIC_SITE_URL is not configured.",
  );
}

export function configuredPublicSiteUrl(
  get: (name: string) => string | undefined,
): string | undefined {
  return get("PUBLIC_SITE_URL") || get("SITE_URL") || undefined;
}

export function resolvePublicSiteOriginFromEnv(
  get: (name: string) => string | undefined,
): string {
  return resolvePublicSiteOrigin(configuredPublicSiteUrl(get), get("ENVIRONMENT"));
}
