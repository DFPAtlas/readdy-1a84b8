import PlatformAdminGuard from './PlatformAdminGuard';
import type * as React from "react";
import { useLocation, Navigate } from 'react-router-dom';
import { useActiveWedding } from '@/context/ActiveWeddingProvider';
import { useAuth } from '@/context/AuthProvider';
import { isDemoMode } from '@/demo/demoConfig';

interface AuthGuardProps {
  children: React.ReactNode;
}

export default function AuthGuard({ children }: AuthGuardProps) {
  const { loading, profileLoading, isAuthenticated, isDemoSession, profile } = useAuth();
  const { weddings, loading: weddingsLoading } = useActiveWedding();
  const location = useLocation();
  const { pathname } = location;
  const isAdminRoute = pathname === '/app/admin' || pathname.startsWith('/app/admin/');
  const isAccountRoute = ['/app/support', '/app/account/privacy'].includes(pathname);
  const requiresOnboardingCheck = !isAdminRoute && !isAccountRoute && pathname !== '/app/onboarding';

  // ── Demo mode: always allow ──
  if (isDemoMode || isDemoSession) {
    return <>{children}</>;
  }

  // ── Auth loading: branded spinner ──
  if (loading) {
    return (
      <div className="min-h-screen bg-background-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto flex items-center justify-center rounded-full bg-primary-50 text-primary-500 mb-4">
            <i className="ri-loader-4-line animate-spin text-2xl" />
          </div>
          <p className="text-sm text-foreground-500 font-label">Loading your account...</p>
        </div>
      </div>
    );
  }

  // ── No session: redirect to login ──
  if (!isAuthenticated) {
    const returnTo = location.pathname + location.search;
    const params = new URLSearchParams();
    if (returnTo !== '/login' && returnTo !== '/signup') {
      params.set('redirect', returnTo);
    }
    const redirectPath = `/login${params.toString() ? `?${params.toString()}` : ''}`;
    return <Navigate to={redirectPath} replace />;
  }

  // Wait for active memberships before deciding whether this account needs setup.
  if (profileLoading || (requiresOnboardingCheck && !profile?.onboarding_completed && weddingsLoading)) {
    return (
      <div className="min-h-screen bg-background-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto flex items-center justify-center rounded-full bg-primary-50 text-primary-500 mb-4">
            <i className="ri-loader-4-line animate-spin text-2xl" />
          </div>
          <p className="text-sm text-foreground-500 font-label">Loading your profile...</p>
        </div>
      </div>
    );
  }

  if (isAdminRoute) return <PlatformAdminGuard>{children}</PlatformAdminGuard>;

  if (isAccountRoute) return <>{children}</>;

  // ── Onboarding incomplete → redirect ──
  const isInvitedMember = weddings.some(wedding => wedding.role !== 'owner' && wedding.membershipStatus === 'active');
  if (requiresOnboardingCheck && !profile?.onboarding_completed && !isInvitedMember) {
    return <Navigate to="/app/onboarding" replace />;
  }

  // ── All good ──
  return <>{children}</>;
}