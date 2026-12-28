import { describe, expect, it } from 'vitest';
import {
  giftContributionOutcome,
  validContributionId,
} from '../../../supabase/functions/_shared/giftContributionStatus';
import { outcomeFromStatusResponse } from '../giftContributionStatus';

describe('gift contribution confirmation', () => {
  it('accepts only webhook-confirmed payment statuses as received', () => {
    expect(giftContributionOutcome('paid')).toBe('confirmed');
    expect(giftContributionOutcome('partially_refunded')).toBe('confirmed');
    expect(giftContributionOutcome('dispute_won')).toBe('confirmed');
  });

  it('keeps in-flight payments pending', () => {
    expect(giftContributionOutcome('pending')).toBe('pending');
    expect(giftContributionOutcome('processing')).toBe('pending');
    expect(giftContributionOutcome('refund_pending')).toBe('pending');
    expect(giftContributionOutcome('disputed')).toBe('pending');
  });

  it('treats unsuccessful payments as failed', () => {
    expect(giftContributionOutcome('failed')).toBe('failed');
    expect(giftContributionOutcome('expired')).toBe('failed');
    expect(giftContributionOutcome('refunded')).toBe('failed');
    expect(giftContributionOutcome('dispute_lost')).toBe('failed');
  });

  it('does not treat a missing or unknown status as received', () => {
    expect(giftContributionOutcome(null)).toBe('unknown');
    expect(giftContributionOutcome('')).toBe('unknown');
    expect(outcomeFromStatusResponse({ found: false })).toBe('unknown');
    expect(outcomeFromStatusResponse({ found: true, payment_status: 'processing' })).toBe('pending');
    expect(outcomeFromStatusResponse({ found: true, outcome: 'confirmed' })).toBe('confirmed');
  });

  it('accepts contribution ids in UUID form only', () => {
    expect(validContributionId('9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d')).toBe(true);
    expect(validContributionId('not-a-uuid')).toBe(false);
    expect(validContributionId('')).toBe(false);
  });
});
