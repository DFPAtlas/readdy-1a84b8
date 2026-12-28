import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '@/components/feature/AppShell';
import { useActiveWedding } from '@/hooks/useActiveWedding';
import { canAccessGuestDirectory, canExportGuestCsv } from '@/lib/guestToolAccess';

interface GuestToolsAccessGateProps {
  children: ReactNode;
  /** Guest CSV export needs canExportPrivateData, matching WorkspaceExports. */
  requireExport?: boolean;
}

export default function GuestToolsAccessGate({
  children,
  requireExport = false,
}: GuestToolsAccessGateProps) {
  const { permissions, loading } = useActiveWedding();

  if (loading) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto py-16 text-center">
          <p className="text-sm text-foreground-500">Checking your access…</p>
        </div>
      </AppShell>
    );
  }

  const allowed = requireExport
    ? canExportGuestCsv(permissions)
    : canAccessGuestDirectory(permissions);

  if (!allowed) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto py-16 text-center">
          <div className="w-16 h-16 mx-auto flex items-center justify-center rounded-full bg-secondary-100 text-foreground-500 mb-4">
            <i className="ri-lock-line text-2xl" />
          </div>
          <h1 className="font-heading text-2xl text-foreground-900 mb-2">No access</h1>
          <p className="text-sm text-foreground-500 mb-6">
            {requireExport
              ? 'Your wedding role does not allow private data exports.'
              : 'Your wedding role does not allow access to guest details, households, tags, import or export.'}
          </p>
          <Link to="/app/dashboard" className="btn-outline text-sm cursor-pointer">
            Back to dashboard
          </Link>
        </div>
      </AppShell>
    );
  }

  return <>{children}</>;
}
