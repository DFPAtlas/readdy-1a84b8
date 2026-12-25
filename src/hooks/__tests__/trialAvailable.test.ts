import { expect, it } from 'vitest';
import { trialAvailable } from '../useSubscription';

it('offers a trial only before the first paid plan', () => {
  expect(trialAvailable(null)).toBe(true);
  // An abandoned checkout leaves a row with no Stripe subscription, and the server still allows a trial.
  expect(trialAvailable({ stripeSubscriptionId: null, trialEnd: null })).toBe(true);
  expect(trialAvailable({ stripeSubscriptionId: 'sub_1', trialEnd: null })).toBe(false);
  expect(trialAvailable({ stripeSubscriptionId: null, trialEnd: '2026-12-31T00:00:00Z' })).toBe(false);
});
