import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { useOnboardingProgress } from '../useOnboardingProgress';

const db = vi.hoisted(() => ({ counts: {} as Record<string, number>, website: 'draft', fail: '' }));
vi.mock('@/demo/demoConfig', async (original) => ({ ...(await original<object>()), isDemoMode: false }));
vi.mock('@/demo/useDemoDataSafe', () => ({ useDemoDataSafe: () => null }));
vi.mock('@/hooks/useActiveWedding', () => ({ useActiveWedding: () => ({ weddingId: 'w', loading: false }) }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from(table: string) {
      const result = () => Promise.resolve(db.fail === table
        ? { data: null, count: null, error: new Error('Unavailable') }
        : { data: table === 'wedding_website_configs' ? { status: db.website } : null, count: db.counts[table] ?? 0, error: null });
      const query: Record<string, unknown> = { then: (ok: never, bad: never) => result().then(ok, bad) };
      for (const method of ['select', 'eq', 'in', 'not', 'single', 'maybeSingle']) query[method] = () => query;
      return query;
    },
  },
}));

beforeEach(() => { db.counts = { wedding_members: 1 }; db.website = 'draft'; db.fail = ''; });
afterEach(cleanup);

async function step(key: string) {
  const { result } = renderHook(() => useOnboardingProgress());
  // Never shows "0 complete" before the checks have run.
  expect(result.current.loading).toBe(true);
  await waitFor(() => expect(result.current.loading).toBe(false));
  return { ...result.current.steps.find((s) => s.key === key)!, error: result.current.error };
}

it('sends "Publish guest experience" to the website editor, not the unpublished public page', async () => {
  expect((await step('publish-experience')).route).toBe('/app/website');
});

it('sends it to the guest portal settings once the website is published', async () => {
  db.website = 'published';
  expect(await step('publish-experience')).toMatchObject({ route: '/app/rsvp-settings', completed: false });
});

it('counts active members or a live invitation as inviting a collaborator', async () => {
  expect((await step('invite-collaborator')).completed).toBe(false);
  db.counts.wedding_members = 5;
  expect((await step('invite-collaborator')).completed).toBe(true);
  db.counts = { wedding_members: 1, wedding_member_invitations: 1 };
  expect((await step('invite-collaborator')).completed).toBe(true);
});

it('reports a check that failed', async () => {
  db.fail = 'wedding_members';
  expect((await step('invite-collaborator')).error).toContain('could not be loaded');
});
