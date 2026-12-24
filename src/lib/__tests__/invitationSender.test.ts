import { describe, expect, it } from 'vitest';
import { voworaInvitationSender } from '../../../supabase/functions/_shared/invitationSender';

describe('Vowora invitation sender', () => {
  it("shows the couple's names on Vowora's address", () => {
    expect(voworaInvitationSender('Emma', 'James', 'vowora.uk')).toBe('"Emma & James" <noreply@vowora.uk>');
  });
  it('copes with one or no names', () => {
    expect(voworaInvitationSender('Emma', null, 'vowora.uk')).toBe('"Emma" <noreply@vowora.uk>');
    expect(voworaInvitationSender(' ', undefined, 'vowora.uk')).toBe('"Wedding invitation" <noreply@vowora.uk>');
  });
  it('does not let a name change the header or the address', () => {
    expect(voworaInvitationSender('Eve" <eve@bad.test>\r\nBcc: x', 'O\'Neil, Jr.', 'vowora.uk'))
      .toBe('"Eve eve@bad.test Bcc: x & O\'Neil, Jr." <noreply@vowora.uk>');
  });
});
