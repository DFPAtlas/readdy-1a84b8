import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActiveWeddingProvider, useActiveWedding } from '@/context/ActiveWeddingProvider';

const mocks = vi.hoisted(() => ({
  auth: { user: null as { id: string } | null, loading: false, isDemoSession: false },
  from: vi.fn(),
}));
vi.mock('@/context/AuthProvider', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/lib/supabase', () => ({ supabase: { from: mocks.from } }));
vi.mock('@/demo/demoConfig', () => ({ isDemoMode: false, DEMO_CONFIG: {} }));

const accountA = 'a';
const accountB = 'b';
const weddingA = 'a-first';
const weddingB = 'a-second';
const weddingC = 'b-first';
const storageKey = (user: string) => `vowora.activeWeddingId:${user}`;

function membership(user: string, wedding: string, status = 'active', role = 'owner') {
  return {
    id: `${user}:${wedding}`, user_id: user, wedding_id: wedding, status, role,
    weddings: { id: wedding, title: wedding, status: 'active' },
  };
}

type Row = ReturnType<typeof membership>;
type Result<T> = Promise<{ data: T; error: null }>;
let list: (user: string) => Result<Row[]>;
let lookup: (user: string, wedding: string) => Result<Row | null>;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function wrapper({ children }: { children: ReactNode }) {
  return <ActiveWeddingProvider>{children}</ActiveWeddingProvider>;
}

function renderWedding() {
  return renderHook(() => useActiveWedding(), { wrapper });
}

beforeEach(() => {
  localStorage.clear();
  mocks.auth.user = { id: accountA };
  list = async (user) => ({
    data: user === accountA ? [membership(user, weddingA), membership(user, weddingB)] : [membership(user, weddingC)],
    error: null,
  });
  lookup = async (user, wedding) => ({ data: membership(user, wedding), error: null });
  mocks.from.mockReset();
  mocks.from.mockImplementation((table: string) => {
    expect(table).toBe('wedding_members');
    const filters: Record<string, string> = {};
    const query = {
      select: () => query,
      eq: (column: string, value: string) => { filters[column] = value; return query; },
      then: (resolve: (value: Awaited<Result<Row[]>>) => void) => {
        expect(filters.status).toBe('active');
        return list(filters.user_id).then(resolve);
      },
      maybeSingle: () => {
        expect(filters.status).toBe('active');
        return lookup(filters.user_id, filters.wedding_id);
      },
    };
    return query;
  });
});
afterEach(cleanup);

describe('active wedding selection', () => {
  it('restores the same account selection on remount and after another account signs in', async () => {
    localStorage.setItem('vowora.activeWeddingId', weddingB);
    const first = renderWedding();
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    expect(first.result.current.activeWeddingId).toBeNull();
    expect(localStorage.getItem('vowora.activeWeddingId')).toBeNull();

    await act(async () => { expect(await first.result.current.selectWedding(weddingB)).toBe(true); });
    first.unmount();
    const second = renderWedding();
    await waitFor(() => expect(second.result.current.activeWeddingId).toBe(weddingB));

    mocks.auth.user = null;
    second.rerender();
    expect(second.result.current.weddings).toEqual([]);
    expect(second.result.current.activeMembership).toBeNull();
    expect(localStorage.getItem(storageKey(accountA))).toBe(weddingB);

    mocks.auth.user = { id: accountB };
    second.rerender();
    await waitFor(() => expect(second.result.current.activeWeddingId).toBe(weddingC));
    expect(second.result.current.weddings.map(({ id }) => id)).toEqual([weddingC]);
    expect(second.result.current.activeMembership?.user_id).toBe(accountB);

    mocks.auth.user = { id: accountA };
    second.rerender();
    await waitFor(() => expect(second.result.current.activeWeddingId).toBe(weddingB));
  });

  it('validates a newly joined wedding against the fresh account membership results', async () => {
    const { result } = renderWedding();
    await waitFor(() => expect(result.current.loading).toBe(false));
    list = async () => ({ data: [membership(accountA, weddingA), membership(accountA, weddingC, 'active', 'planner')], error: null });
    await act(async () => { await result.current.refreshWeddings(weddingC); });
    expect(result.current.activeWeddingId).toBe(weddingC);
    expect(result.current.role).toBe('planner');
    expect(localStorage.getItem(storageKey(accountA))).toBe(weddingC);
  });

  it('drops a stale preference and rejects foreign, inactive and mismatched memberships', async () => {
    localStorage.setItem(storageKey(accountA), weddingB);
    list = async () => ({
      data: [
        membership(accountA, weddingB, 'revoked'), membership(accountB, weddingC),
        { ...membership(accountA, 'mismatch'), weddings: { id: weddingC, title: 'foreign', status: 'active' } },
      ],
      error: null,
    });
    const { result } = renderWedding();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.weddings).toEqual([]);
    expect(result.current.activeWeddingId).toBeNull();
    expect(result.current.permissions.canManageInvitations).toBe(false);
    expect(localStorage.getItem(storageKey(accountA))).toBeNull();
  });

  it('keeps the latest selection and permission when responses return out of order', async () => {
    const first = deferred<Awaited<Result<Row | null>>>();
    const second = deferred<Awaited<Result<Row | null>>>();
    lookup = (_user, id) => id === weddingA ? first.promise : second.promise;
    const { result } = renderWedding();
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      void result.current.selectWedding(weddingA);
      void result.current.selectWedding(weddingB);
    });
    await act(async () => { second.resolve({ data: membership(accountA, weddingB, 'active', 'viewer'), error: null }); });
    await act(async () => { first.resolve({ data: membership(accountA, weddingA), error: null }); });
    expect(result.current.activeWeddingId).toBe(weddingB);
    expect(result.current.role).toBe('viewer');
    expect(result.current.permissions.canManageInvitations).toBe(false);
    expect(localStorage.getItem(storageKey(accountA))).toBe(weddingB);
  });

  it('ignores a refresh from the previous account and ignores a selection after clearing it', async () => {
    const pendingRefresh = deferred<Awaited<Result<Row[]>>>();
    const pendingSelection = deferred<Awaited<Result<Row | null>>>();
    const { result, rerender } = renderWedding();
    await waitFor(() => expect(result.current.loading).toBe(false));
    list = (user) => user === accountA
      ? pendingRefresh.promise
      : Promise.resolve({ data: [membership(accountB, weddingC)], error: null });
    act(() => { void result.current.refreshWeddings(); });

    mocks.auth.user = { id: accountB };
    rerender();
    await waitFor(() => expect(result.current.activeWeddingId).toBe(weddingC));
    await act(async () => { pendingRefresh.resolve({ data: [membership(accountA, weddingA)], error: null }); });
    expect(result.current.activeWeddingId).toBe(weddingC);
    expect(localStorage.getItem(storageKey(accountA))).toBeNull();

    lookup = () => pendingSelection.promise;
    act(() => {
      void result.current.selectWedding(weddingC);
      result.current.clearActiveWedding();
    });
    await act(async () => { pendingSelection.resolve({ data: membership(accountB, weddingC), error: null }); });
    expect(result.current.activeWeddingId).toBeNull();
    expect(localStorage.getItem(storageKey(accountB))).toBeNull();
  });
});
