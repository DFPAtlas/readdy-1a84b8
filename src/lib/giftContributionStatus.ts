import {
  giftContributionOutcome,
  validContributionId,
  type GiftContributionOutcome,
} from '../../supabase/functions/_shared/giftContributionStatus';

export { giftContributionOutcome, validContributionId };
export type { GiftContributionOutcome };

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
