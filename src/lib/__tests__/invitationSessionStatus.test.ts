import { describe, expect, it } from 'vitest';
import { isInvitationSessionAllowed } from '../../../supabase/functions/_shared/invitationSessionStatus';

describe('guest invitation session status', () => {
  it('allows existing valid preview and sent statuses', () => {
    for (const status of ['draft', 'ready', 'sent']) expect(isInvitationSessionAllowed(status)).toBe(true);
  });
  it('denies cancelled, archived, missing and unknown statuses on a previously issued session', () => {
    for (const status of ['cancelled', 'archived', 'unknown', '', null, undefined]) expect(isInvitationSessionAllowed(status)).toBe(false);
  });
});
