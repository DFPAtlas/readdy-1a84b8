import { createContext, useContext, useState, useLayoutEffect, useCallback, useRef, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthProvider';
import { isDemoMode, DEMO_CONFIG } from '@/demo/demoConfig';
import { getPermissions } from '@/lib/permissions';
import type {
  AccessibleWedding,
  ActiveWeddingState,
  WeddingMembership,
  WeddingPermissions,
  WeddingRole,
} from '@/types/membership';

// ── Re-export compatible ActiveWedding type ──

export interface ActiveWedding {
  id: string;
  title: string;
  partner_one_name: string;
  partner_two_name: string;
  wedding_date: string | null;
  slug: string;
  status: string;
  timezone?: string;
  location?: string;
  role?: WeddingRole;
  membershipStatus?: string;
}

export type WeddingState = ActiveWeddingState;

// ── Local storage key ──

const STORAGE_KEY = 'vowora.activeWeddingId';

// ── Context shape ──

export interface ActiveWeddingContextValue {
  weddings: AccessibleWedding[];
  wedding: ActiveWedding | null;
  activeWedding: AccessibleWedding | null;
  activeMembership: WeddingMembership | null;
  membership: WeddingMembership | null;
  weddingId: string | null;
  activeWeddingId: string | null;
  role: WeddingRole | null;
  permissions: WeddingPermissions;
  weddingState: ActiveWeddingState;
  loading: boolean;
  error: string | null;
  selectWedding: (weddingId: string) => Promise<boolean>;
  refetch: () => Promise<void>;
  refreshWeddings: (preferredWeddingId?: string) => Promise<void>;
  clearActiveWedding: () => void;
}

const ActiveWeddingContext = createContext<ActiveWeddingContextValue | null>(null);

// ── Result row from joined query ──

interface MembershipRow {
  id: string;
  wedding_id: string;
  user_id: string;
  role: WeddingRole;
  status: string;
  invited_by: string | null;
  invited_email: string | null;
  accepted_at: string | null;
  created_at: string;
  updated_at: string;
  weddings: {
    id: string;
    title: string;
    partner_one_name: string;
    partner_two_name: string;
    wedding_date: string | null;
    slug: string;
    status: string;
    timezone?: string;
    location?: string;
  } | null;
}

// ── Helpers ──

function accessibleToActive(wedding: AccessibleWedding): ActiveWedding {
  return {
    id: wedding.id,
    title: wedding.title,
    partner_one_name: wedding.partner_one_name,
    partner_two_name: wedding.partner_two_name,
    wedding_date: wedding.wedding_date,
    slug: wedding.slug,
    status: wedding.status,
    timezone: wedding.timezone,
    location: wedding.location,
    role: wedding.role,
    membershipStatus: wedding.membershipStatus,
  };
}

function rowToMembership(row: MembershipRow): WeddingMembership {
  return {
    id: row.id,
    wedding_id: row.wedding_id,
    user_id: row.user_id,
    role: row.role,
    status: row.status as WeddingMembership['status'],
    invited_by: row.invited_by,
    invited_email: row.invited_email,
    accepted_at: row.accepted_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// ── Provider ──

export function ActiveWeddingProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading, isDemoSession } = useAuth();

  const [weddings, setWeddings] = useState<AccessibleWedding[]>([]);
  const [activeWedding, setActiveWedding] = useState<AccessibleWedding | null>(null);
  const [activeMembership, setActiveMembership] = useState<WeddingMembership | null>(null);
  const [weddingState, setWeddingState] = useState<ActiveWeddingState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const userId = user?.id;
  const sessionKey = JSON.stringify([userId, isDemoSession, authLoading]);
  const sessionRef = useRef<{ key: string; request: number } | null>(null);
  const [stateSessionKey, setStateSessionKey] = useState(sessionKey);

  // Reset before rendering consumers, while preserving their sign-in and routing state.
  if (stateSessionKey !== sessionKey) {
    setStateSessionKey(sessionKey);
    setWeddings([]);
    setActiveWedding(null);
    setActiveMembership(null);
    setWeddingState('loading');
    setError(null);
    setLoading(true);
  }

  // ── Fetch memberships + weddings ──

  const fetchWeddings = useCallback(async (preferredWeddingId?: string) => {
    const session = sessionRef.current;
    if (!userId || isDemoSession || authLoading || session?.key !== sessionKey) return;
    const request = ++session.request;

    setLoading(true);
    setError(null);
    setWeddingState('loading');

    try {
      const { data, error: queryErr } = await supabase
        .from('wedding_members')
        .select(`
          id,
          wedding_id,
          user_id,
          role,
          status,
          invited_by,
          invited_email,
          accepted_at,
          created_at,
          updated_at,
          weddings!inner (
            id,
            title,
            partner_one_name,
            partner_two_name,
            wedding_date,
            slug,
            timezone,
            location,
            status
          )
        `)
        .eq('user_id', userId)
        .eq('status', 'active');

      if (sessionRef.current !== session || request !== session.request) return;

      if (queryErr) {
        if (queryErr.code === '42P01') {
          clearActiveWedding(userId);
          setWeddings([]);
          setActiveWedding(null);
          setActiveMembership(null);
          setWeddingState('no_wedding');
          setLoading(false);
          return;
        }
        throw queryErr;
      }

      const rows = ((data || []) as unknown as MembershipRow[]).filter(
        (row) => row.user_id === userId && row.status === 'active' && row.weddings?.id === row.wedding_id,
      );

      const accessible: AccessibleWedding[] = [];
      for (const m of rows) {
        const w = m.weddings;
        if (!w) continue;
        accessible.push({
          id: w.id,
          title: w.title || '',
          partner_one_name: w.partner_one_name || '',
          partner_two_name: w.partner_two_name || '',
          wedding_date: w.wedding_date,
          slug: w.slug || '',
          status: w.status || 'active',
          timezone: w.timezone,
          location: w.location,
          role: m.role,
          membershipStatus: m.status as WeddingMembership['status'],
        });
      }

      setWeddings(accessible);

      const storedId = readActiveWeddingId(userId);
      const preferred = accessible.find((w) => w.id === preferredWeddingId);
      const selected = preferred ?? (accessible.length === 1 ? accessible[0] : accessible.find((w) => w.id === storedId));
      const membership = selected && rows.find((row) => row.wedding_id === selected.id);

      if (selected && membership) {
        setActiveWedding(selected);
        setActiveMembership(rowToMembership(membership));
        setActiveWeddingId(userId, selected.id);
        setWeddingState('ready');
      } else {
        clearActiveWedding(userId);
        setActiveWedding(null);
        setActiveMembership(null);
        setWeddingState('no_wedding');
      }
    } catch (err: unknown) {
      if (sessionRef.current !== session || request !== session.request) return;
      setWeddings([]);
      setActiveWedding(null);
      setActiveMembership(null);
      setError(err instanceof Error ? err.message : 'Failed to load wedding memberships');
      setWeddingState('error');
    } finally {
      if (sessionRef.current === session && request === session.request) setLoading(false);
    }
  }, [authLoading, isDemoSession, sessionKey, userId]);

  // ── Initial load ──

  useLayoutEffect(() => {
    if (authLoading) return;

    if (isDemoSession || !userId) {
      setLoading(false);
      setWeddingState(isDemoSession ? 'ready' : 'no_wedding');
      return;
    }

    sessionRef.current = { key: sessionKey, request: 0 };
    void fetchWeddings();

    return () => {
      sessionRef.current = null;
    };
  }, [authLoading, isDemoSession, sessionKey, userId, fetchWeddings]);

  // ── Select wedding ──

  const selectWedding = useCallback(async (weddingId: string) => {
    const session = sessionRef.current;
    if (!userId || session?.key !== sessionKey) return false;
    const matched = weddings.find((w) => w.id === weddingId);
    if (!matched) {
      setError('You do not have access to this wedding.');
      return false;
    }
    const request = ++session.request;

    try {
      const { data, error: queryErr } = await supabase
        .from('wedding_members')
        .select('id, wedding_id, user_id, role, status, invited_by, invited_email, accepted_at, created_at, updated_at')
        .eq('wedding_id', weddingId)
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();

      if (sessionRef.current !== session || request !== session.request) return false;
      if (queryErr) throw queryErr;

      const membership = data as WeddingMembership | null;
      if (membership?.user_id !== userId || membership.wedding_id !== weddingId || membership.status !== 'active') {
        if (readActiveWeddingId(userId) === weddingId) clearActiveWedding(userId);
        setActiveWedding(null);
        setActiveMembership(null);
        setWeddingState('access_denied');
        setError('You no longer have access to this wedding.');
        setWeddings((prev) => prev.filter((w) => w.id !== weddingId));
        return false;
      }

      const selected = { ...matched, role: membership.role, membershipStatus: membership.status };
      setWeddings((prev) => prev.map((w) => w.id === weddingId ? selected : w));
      setActiveWedding(selected);
      setActiveMembership(membership);
      setActiveWeddingId(userId, weddingId);
      setWeddingState('ready');
      setError(null);
      return true;
    } catch (err: unknown) {
      if (sessionRef.current !== session || request !== session.request) return false;
      setActiveWedding(null);
      setActiveMembership(null);
      setWeddingState('error');
      setError(err instanceof Error ? err.message : 'Failed to select wedding');
      return false;
    } finally {
      if (sessionRef.current === session && request === session.request) setLoading(false);
    }
  }, [sessionKey, userId, weddings]);

  const clearSelection = useCallback(() => {
    const session = sessionRef.current;
    if (!userId || session?.key !== sessionKey) return;
    session.request += 1;
    clearActiveWedding(userId);
    setLoading(false);
    setError(null);
    setActiveWedding(null);
    setActiveMembership(null);
    setWeddingState('no_wedding');
  }, [sessionKey, userId]);

  // ── Derived values ──

  const role = activeWedding?.role || null;
  const permissions = getPermissions(role);
  const wedding = activeWedding ? accessibleToActive(activeWedding) : null;
  const weddingId = activeWedding?.id || null;

  const value: ActiveWeddingContextValue = {
    weddings,
    wedding,
    activeWedding,
    activeMembership,
    membership: activeMembership,
    weddingId,
    activeWeddingId: weddingId,
    role,
    permissions,
    weddingState,
    loading,
    error,
    selectWedding,
    refetch: fetchWeddings,
    refreshWeddings: fetchWeddings,
    clearActiveWedding: clearSelection,
  };

  return (
    <ActiveWeddingContext.Provider value={value}>
      {children}
    </ActiveWeddingContext.Provider>
  );
}

// ── Hook ──

export function useActiveWedding(): ActiveWeddingContextValue {
  const ctx = useContext(ActiveWeddingContext);

  if (!ctx) {
    if (isDemoMode) {
      const demoWedding: ActiveWedding = {
        id: DEMO_CONFIG.weddingId,
        title: 'Emma & James',
        partner_one_name: 'Emma',
        partner_two_name: 'James',
        wedding_date: '2027-04-24',
        slug: DEMO_CONFIG.publicSlug,
        status: 'active',
        role: 'owner',
        membershipStatus: 'active',
      };
      return {
        weddings: [],
        wedding: demoWedding,
        activeWedding: null,
        activeMembership: null,
        membership: null,
        weddingId: DEMO_CONFIG.weddingId,
        activeWeddingId: DEMO_CONFIG.weddingId,
        role: 'owner',
        permissions: getPermissions('owner'),
        weddingState: 'ready',
        loading: false,
        error: null,
        selectWedding: async () => false,
        refetch: async () => {},
        refreshWeddings: async () => {},
        clearActiveWedding: () => {},
      };
    }
    throw new Error('useActiveWedding must be used within an ActiveWeddingProvider');
  }
  return ctx;
}

// ── Standalone helpers ──

function readActiveWeddingId(userId: string): string | null {
  try {
    // A legacy browser-wide preference has no account identity to validate.
    localStorage.removeItem(STORAGE_KEY);
    return localStorage.getItem(`${STORAGE_KEY}:${userId}`);
  } catch {
    return null;
  }
}

function setActiveWeddingId(userId: string, id: string): void {
  try {
    localStorage.setItem(`${STORAGE_KEY}:${userId}`, id);
  } catch {
    // A blocked preference store must not prevent an in-memory selection.
  }
}

function clearActiveWedding(userId: string): void {
  try {
    localStorage.removeItem(`${STORAGE_KEY}:${userId}`);
  } catch {
    // The in-memory selection still clears.
  }
}
