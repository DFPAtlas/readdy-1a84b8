import { describe, expect, it } from 'vitest';
import { directDeliveryEvent, lookupInvitationDelivery } from '../../../supabase/functions/_shared/invitationDelivery';
import { invitationTargetIds } from '../../../supabase/functions/_shared/invitationSendPolicy';

describe('direct invitation delivery lookup', () => {
  const message = { id: 'message', tags: [
    { name: 'type', value: 'wedding_invitation' }, { name: 'wedding_id', value: 'wedding' },
  ], last_event: 'delivered' };
  it('makes no provider call without a dedicated lookup key', async () => {
    let calls = 0;
    for (const key of [undefined, '  ']) {
      expect(await lookupInvitationDelivery('message', 'wedding', key, async () => {
        calls++;
        return Response.json(message);
      })).toEqual({ reason: 'tracking_unavailable' });
    }
    expect(calls).toBe(0);
  });
  it('distinguishes denied access from temporary failures without leaking provider responses', async () => {
    for (const status of [401, 403, 429, 500]) {
      const result = await lookupInvitationDelivery('message', 'wedding', 'test', async () =>
        new Response('private provider details', { status }));
      expect(result).toEqual({ reason: status === 401 || status === 403 ? 'tracking_unavailable' : 'retry_later' });
    }
    expect(await lookupInvitationDelivery('message', 'wedding', 'test', async () => {
      throw new Error('timeout');
    })).toEqual({ reason: 'retry_later' });
  });
  it('only reads the requested message and checks wedding ownership', async () => {
    for (const wedding of ['wedding', 'other']) {
      const result = await lookupInvitationDelivery('message', wedding, 'test', async (url, options) => {
        expect(url).toBe('https://api.resend.com/emails/message');
        expect(options.method).toBe('GET');
        expect(options.redirect).toBe('error');
        expect(options.headers).toEqual({ Authorization: 'Bearer test' });
        return Response.json(message);
      });
      expect(result).toEqual({ event: wedding === 'wedding' ? 'email.delivered' : null });
    }
  });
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
