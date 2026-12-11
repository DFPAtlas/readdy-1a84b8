import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { execPath } from 'node:process';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';

it('records exactly one schema-valid audit event per issued guest session', () => {
  const endpoint = pathToFileURL(resolve('supabase/functions/validate-invitation/index.ts')).href;
  // Run the production Edge handler under Node with a mocked Deno server and Supabase client.
  const harness = `
    import assert from 'node:assert/strict';
    import { createHash } from 'node:crypto';
    import { registerHooks } from 'node:module';
    let handler;
    const inserts = [];
    const rows = {
      invitation_access_tokens: { id: 'token', wedding_id: 'wedding', invitation_id: 'invitation' },
      invitations: { id: 'invitation', status: 'sent' },
      weddings: { id: 'wedding' },
      guest_portal_settings: { portal_enabled: true },
      guest_access_sessions: { id: 'session' },
    };
    globalThis.Deno = {
      serve(callback) { handler = callback; },
      env: { get() { return undefined; } },
    };
    globalThis.fetch = () => { throw new Error('Unexpected outbound request'); };
    globalThis.auditTestClient = {
      from(table) {
        const result = { data: rows[table] ?? null, error: null, count: 0 };
        const query = {
          select: () => query,
          eq: () => query,
          gte: () => query,
          in: () => query,
          update: () => query,
          insert: (payload) => { inserts.push({ table, payload }); return query; },
          maybeSingle: async () => result,
          single: async () => result,
          then: (resolve) => Promise.resolve(result).then(resolve),
        };
        return query;
      },
    };
    registerHooks({
      resolve(specifier, context, nextResolve) {
        if (specifier === 'npm:@supabase/supabase-js@2.57.4') {
          return {
            url: 'data:text/javascript,export const createClient = () => globalThis.auditTestClient;',
            shortCircuit: true,
          };
        }
        return nextResolve(specifier, context);
      },
    });
    await import(process.argv[1]);
    async function validate(rawToken) {
      const response = await handler(new Request('https://edge.example/validate-invitation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://vowora.uk' },
        body: JSON.stringify({ rawToken }),
      }));
      assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://vowora.uk');
      return response.json();
    }

    assert.equal((await validate('short')).valid, false);
    assert.equal(inserts.filter(({ table }) => table === 'guest_portal_activity').length, 0);

    const issued = [];
    for (let count = 1; count <= 2; count++) {
      const response = await validate('fixture-invitation-token');
      assert.equal(response.valid, true);
      issued.push(response.session_id);
      const logs = inserts.filter(({ table }) => table === 'guest_portal_activity');
      assert.equal(logs.length, count);
      const event = logs.at(-1).payload;
      assert.deepEqual(Object.keys(event).sort(), [
        'access_token_id', 'actor_type', 'event_type', 'invitation_id', 'security_metadata', 'summary', 'wedding_id',
      ]);
      assert.equal(event.event_type, 'session_created');
      assert.equal(event.access_token_id, 'token');
      assert.equal(event.wedding_id, 'wedding');
      assert.equal(event.invitation_id, 'invitation');
      assert.match(event.security_metadata.fingerprint, /^[a-f0-9]{64}$/);
      assert.equal(inserts.filter(({ table, payload }) =>
        table === 'invitation_access_activity' && payload.event_type === 'access_granted').length, count);
      const stored = inserts.filter(({ table }) => table === 'guest_access_sessions').at(-1).payload;
      assert.equal(stored.session_hash, createHash('sha256').update(response.session_id).digest('hex'));
    }
    assert.notEqual(issued[0], issued[1]);
    process.stdout.write('verified');
  `;
  expect(execFileSync(execPath, ['--input-type=module', '-e', harness, endpoint], {
    encoding: 'utf8',
    timeout: 10000,
  })).toBe('verified');
});
