import { Outlet, useLocation } from 'react-router-dom';
import SubscriptionGuard from '@/components/feature/SubscriptionGuard';
import WeddingWorkspace from './WeddingWorkspace';
import { isDemoMode } from '@/demo/demoConfig';
import AuthGuard from '@/components/feature/AuthGuard';
import { useAuth } from '@/context/AuthProvider';
import { useActiveWedding } from '@/context/ActiveWeddingProvider';
import { usePrivateRouteSeo } from '@/hooks/usePrivateRouteSeo';

/**
 * Every authenticated screen sits under this layout, so the private metadata
 * contract (unique title + noindex, nofollow, no social preview tags) is
 * applied once here instead of in ~105 individual pages.
 */
export default function AuthLayout() {
  usePrivateRouteSeo();
  const { user, isDemoSession } = useAuth();
  const { activeWeddingId } = useActiveWedding();
  const { pathname } = useLocation();
  const isAccountRoute = ['/app/onboarding', '/app/support', '/app/account/privacy', '/app/admin'].includes(pathname)
    || pathname.startsWith('/app/admin/');
  const scope = JSON.stringify([user?.id, isAccountRoute ? null : activeWeddingId]);

  const independent = isAccountRoute || isDemoMode || isDemoSession
    || /^\/app\/(account|help|notifications)(\/|$)/.test(pathname);
  const content = <SubscriptionGuard key={scope}><Outlet /></SubscriptionGuard>;

  return (
    <AuthGuard>
      {independent ? content : <WeddingWorkspace key={scope}>{content}</WeddingWorkspace>}
    </AuthGuard>
  );
}