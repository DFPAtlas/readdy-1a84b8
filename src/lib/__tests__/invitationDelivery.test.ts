import { describe, expect, it } from 'vitest';
import { directDeliveryEvent } from '../../../supabase/functions/_shared/invitationDelivery';
import { invitationTargetIds } from '../../../supabase/functions/_shared/invitationSendPolicy';

describe('direct invitation delivery lookup', () => {
  const message = { id: 'message', tags: [
    { name: 'type', value: 'wedding_invitation' }, { name: 'wedding_id', value: 'wedding' },
  ], last_event: 'delivered' };
  it('requires a single invitation for the membership check', () => {
    expect(invitationTargetIds('check_delivery', 'inv', ['other'])).toEqual(['inv']);
    expect(invitationTargetIds('check_delivery', null, ['other'])).toEqual([]);
  });
  it('checks message identity and both tags', () => {
    expect(directDeliveryEvent(message, 'other', 'wedding')).toBeNull();
    expect(directDeliveryEvent(message, 'message', 'other')).toBeNull();
    expect(directDeliveryEvent({ ...message, tags: [] }, 'message', 'wedding')).toBeNull();
    expect(directDeliveryEvent({ ...message, tags: message.tags.slice(1) }, 'message', 'wedding')).toBeNull();
  });
  it('keeps unconfirmed messages pending', () => {
    for (const last_event of ['sent', 'queued', 'delivery_delayed', 'unknown'])
      expect(directDeliveryEvent({ ...message, last_event }, 'message', 'wedding')).toBeNull();
  });
  it('matches final provider outcomes', () => {
    for (const last_event of ['delivered', 'failed', 'bounced', 'complained'])
      expect(directDeliveryEvent({ ...message, last_event }, 'message', 'wedding')).toBe('email.' + last_event);
  });
});
