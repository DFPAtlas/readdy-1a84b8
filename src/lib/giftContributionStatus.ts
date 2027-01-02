// Frontend mirror of supabase/functions/_shared/giftContributionStatus.ts.
// Readdy's app build cannot import from the Supabase functions source root.
/** Guest-facing gift contribution confirmation. Only webhook-confirmed payments count as received. */

export const CONFIRMED_GIFT_PAYMENT_STATUSES = [
  "paid",
  "partially_refunded",
  "dispute_won",
] as const;

export const FAILED_GIFT_PAYMENT_STATUSES = [
  "failed",
  "expired",
  "refunded",
  "dispute_lost",
] as const;

export type GiftContributionOutcome = "confirmed" | "pending" | "failed" | "unknown";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function validContributionId(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function giftContributionOutcome(
  paymentStatus: unknown,
): GiftContributionOutcome {
  if (typeof paymentStatus !== "string" || paymentStatus.length === 0) {
    return "unknown";
  }
  if ((CONFIRMED_GIFT_PAYMENT_STATUSES as readonly string[]).includes(paymentStatus)) {
    return "confirmed";
  }
  if ((FAILED_GIFT_PAYMENT_STATUSES as readonly string[]).includes(paymentStatus)) {
    return "failed";
  }
  return "pending";
}

export const GIFT_STATUS_POLL_INTERVAL_MS = 2000;
export const GIFT_STATUS_MAX_ATTEMPTS = 15;

export interface GiftContributionStatusResponse {
  found?: boolean;
  payment_status?: string;
  outcome?: GiftContributionOutcome;
  error?: string;
}

export function outcomeFromStatusResponse(
  payload: GiftContributionStatusResponse | null | undefined,
): GiftContributionOutcome {
  if (!payload || payload.found === false) return 'unknown';
  if (payload.outcome === 'confirmed' || payload.outcome === 'pending' || payload.outcome === 'failed') {
    return payload.outcome;
  }
  return giftContributionOutcome(payload.payment_status);
}
