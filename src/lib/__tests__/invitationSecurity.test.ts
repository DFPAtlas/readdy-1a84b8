// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { edgeGuestCorsHeaders, resolveGuestCorsOrigin } from '../../../supabase/functions/_shared/guestAccess';
import { hardenHeaders, secureHandler } from '../../../supabase/functions/_shared/httpSecurity';
import { canSendInvitation, invitationTargetIds } from '../../../supabase/functions/_shared/invitationSendPolicy';
import { getPermissions } from '../permissions';

const production = 'https://vowora.uk';
const originHeader = 'Access-Control-Allow-Origin';
const localOrigin = 'http://localhost:3000';
const localTlsOrigin = 'https://localhost:3000';
const preview = 'https://preview.example';
const legacy = 'https://legacy.example';
const denied = 'https://vowora.uk.example';
const edgeUrl = 'https://edge.example/invitation-send';

let env: Record<string, string>;
beforeEach(() => {
  env = {};
  vi.stubGlobal('Deno', { env: { get: (name: string) => env[name] } });
});
afterEach(() => vi.unstubAllGlobals());

function guestOrigin(origin: string) {
  return edgeGuestCorsHeaders(new Request(edgeUrl, { headers: { Origin: origin } }))[originHeader];
}

describe('guest CORS', () => {
  it('preserves both production hosts and both configured origin lists', () => {
    env.GUEST_ALLOWED_ORIGINS = ` ${preview} `;
    env.ALLOWED_ORIGINS = legacy;
    for (const origin of [production, 'https://www.vowora.uk', preview, legacy]) {
      expect(guestOrigin(origin)).toBe(origin);
    }
    expect(guestOrigin(denied)).toBeUndefined();
    expect(guestOrigin('null')).toBeUndefined();
  });

  it('never treats wildcard and malformed entries as origins', () => {
    env.GUEST_ALLOWED_ORIGINS = '*, https://preview.example/path, https://preview.example?query, http://preview.example';
    for (const invalid of ['*', preview, 'https://preview.example/path', 'https://preview.example?query', 'http://preview.example']) {
      expect(guestOrigin(invalid)).toBeUndefined();
    }
  });

  it('requires local environment and an explicit loopback listing', () => {
    const loopbacks = [localOrigin, localTlsOrigin, 'https://127.0.0.2:3000', 'https://[::1]:3000', 'https://dev.localhost'];
    env.ALLOW_LOCAL_ORIGINS = 'true';
    env.GUEST_ALLOWED_ORIGINS = loopbacks.join(',');
    for (const environment of ['', 'production', 'development']) {
      env.ENVIRONMENT = environment;
      for (const origin of loopbacks) {
        expect(guestOrigin(origin)).toBe(environment === 'development' ? origin : undefined);
      }
    }
    expect(guestOrigin('http://localhost:8080')).toBeUndefined();
    env.ALLOW_LOCAL_ORIGINS = 'false';
    expect(guestOrigin(localOrigin)).toBeUndefined();
  });

  it('preserves the legacy development opt-in for listed loopback origins', () => {
    env.ENVIRONMENT = 'local';
    env.ALLOWED_ORIGINS = localOrigin;
    expect(guestOrigin(localOrigin)).toBe(localOrigin);
  });
});

describe('invitation CORS through secureHandler', () => {
  it('narrows the audited wildcard policy to an exact trusted origin', () => {
    const headers = new Headers({ [originHeader]: '*' });
    const options = { cors: true, configured: '', local: false };
    expect(hardenHeaders(headers, production, options).get(originHeader)).toBe(production);
    expect(hardenHeaders(headers, denied, options).get(originHeader)).toBeNull();
  });

  it('applies the same policy on OPTIONS, validation failures and authorization responses', async () => {
    env.GUEST_ALLOWED_ORIGINS = `${preview}, ${localTlsOrigin}`;
    env.ALLOWED_ORIGINS = legacy;
    const handler = vi.fn((request: Request) => request.method === 'OPTIONS'
      ? new Response('ok', { headers: { 'Access-Control-Allow-Methods': 'POST, OPTIONS' } })
      : new Response(null, { status: 401 }));
    const secure = secureHandler(handler, { resolveCorsOrigin: resolveGuestCorsOrigin });
    for (const [origin, allowed] of [[production, production], [preview, preview], [legacy, legacy], [denied, null], [localTlsOrigin, null], [null, null]] as const) {
      const headers = new Headers({ 'Content-Type': 'application/json' });
      if (origin) headers.set('Origin', origin);
      const preflight = await secure(new Request(edgeUrl, { method: 'OPTIONS', headers }));
      expect(preflight.status).toBe(200);
      expect(preflight.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');
      expect(preflight.headers.get(originHeader)).toBe(allowed);
      expect(preflight.headers.get('Vary')).toBe('Origin');

      const malformed = await secure(new Request(edgeUrl, { method: 'POST', headers, body: '{bad' }));
      expect(malformed.status).toBe(400);
      expect(malformed.headers.get(originHeader)).toBe(allowed);

      const unauthorized = await secure(new Request(edgeUrl, { method: 'POST', headers, body: '{}' }));
      expect(unauthorized.status).toBe(401);
      expect(unauthorized.headers.get(originHeader)).toBe(allowed);
    }
    expect(handler).toHaveBeenCalledTimes(12);
  });
});

describe('invitation authorization', () => {
  it.each(['owner', 'partner', 'planner', 'collaborator', 'viewer'] as const)(
    'matches the membership permission contract for %s',
    (role) => {
      expect(canSendInvitation(role)).toBe(getPermissions(role).canManageInvitations);
    },
  );

  it('only permits the supported invitation management roles', () => {
    for (const role of ['owner', 'partner', 'planner']) expect(canSendInvitation(role)).toBe(true);
    for (const role of ['viewer', 'collaborator', 'editor', 'constructor', null]) {
      expect(canSendInvitation(role)).toBe(false);
    }
  });

  it.each(['send_individual', 'resend', 'generate_token'])('checks the dispatched target for %s', (action) => {
    expect(invitationTargetIds(action, 'single', [])).toEqual(['single']);
    expect(invitationTargetIds(action, 'single', ['other'])).toEqual(['single']);
    expect(invitationTargetIds(action, undefined, ['other'])).toEqual([]);
  });

  it('checks every bulk target and rejects invalid actions or target lists', () => {
    expect(invitationTargetIds('send_bulk', 'single', ['first', 'second'])).toEqual(['first', 'second']);
    expect(invitationTargetIds('send_bulk', 'single', ['first', null])).toEqual([]);
    expect(invitationTargetIds('unexpected', 'single', ['first'])).toEqual([]);
  });
});
