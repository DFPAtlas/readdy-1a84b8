import { useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useActiveWedding } from '@/hooks/useActiveWedding';
import { getRoleLabel } from '@/lib/permissions';
import AppShell from './AppShell';

function WeddingChooser() {
  const { weddings, selectWedding } = useActiveWedding();
  const [choice, setChoice] = useState('');
  const [pending, setPending] = useState(false);
  return (
    <AppShell>
      <section className="mx-auto mt-12 max-w-lg rounded-2xl border border-secondary-200 bg-white p-6 md:p-10">
        <h1 className="font-heading text-3xl text-foreground-900">Choose a wedding</h1>
        <p className="mt-3 text-sm text-foreground-600">Your access depends on your role at each wedding.</p>
        <form className="mt-6 space-y-4" onSubmit={async event => {
          event.preventDefault();
          if (!choice || pending) return;
          setPending(true);
          if (!await selectWedding(choice)) setPending(false);
        }}>
          <label className="block text-sm font-medium" htmlFor="workspace-choice">Wedding and role</label>
          <select id="workspace-choice" required disabled={pending} value={choice}
            onChange={event => setChoice(event.target.value)}
            className="w-full rounded-lg border border-secondary-200 bg-white p-3">
            <option value="">Select a wedding</option>
            {weddings.map(item => (
              <option key={item.id} value={item.id}>
                {item.title || [item.partner_one_name, item.partner_two_name].filter(Boolean).join(' & ') || 'Wedding'} · {getRoleLabel(item.role)}
              </option>
            ))}
          </select>
          <button type="submit" disabled={!choice || pending} className="btn-primary w-full disabled:opacity-50">
            {pending ? 'Opening…' : 'Open dashboard'}
          </button>
        </form>
      </section>
    </AppShell>
  );
}

// Resolve membership before mounting management pages or their data hooks.
// The database remains responsible for authorisation.
export default function WeddingWorkspace({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { activeWedding, weddings, loading, weddingState, refreshWeddings, role } = useActiveWedding();
  const dashboard = pathname.replace(/\/+$/, '').toLowerCase() === '/app/dashboard';

  if (loading || weddingState === 'loading') return <p role="status" className="p-8">Loading weddings…</p>;
  if (weddingState === 'access_denied' || weddingState === 'error') {
    return (
      <AppShell>
        <p role="alert">We couldn’t confirm your wedding access.</p>
        <button className="btn-outline mt-4" onClick={() => void refreshWeddings()}>Refresh weddings</button>
      </AppShell>
    );
  }
  if (!activeWedding && weddings.length > 0) {
    return dashboard ? <WeddingChooser /> : <Navigate to="/app/dashboard" replace />;
  }
  if (activeWedding && role === 'viewer') {
    if (!dashboard) return <Navigate to="/app/dashboard" replace />;
    const names = [activeWedding.partner_one_name, activeWedding.partner_two_name].filter(Boolean).join(' & ');
    return (
      <AppShell>
        <section className="mx-auto mt-8 max-w-2xl rounded-2xl border border-secondary-200 bg-white p-6 md:p-10">
          <p className="mb-3 text-sm font-medium text-primary-700">Viewer · Read only</p>
          <h1 className="font-heading text-3xl text-foreground-900">{activeWedding.title || names || 'Wedding'}</h1>
          {names && names !== activeWedding.title && <p className="mt-3">{names}</p>}
          {activeWedding.wedding_date && (
            <time className="mt-2 block" dateTime={activeWedding.wedding_date}>
              {new Date(activeWedding.wedding_date + 'T12:00:00').toLocaleDateString('en-GB', { dateStyle: 'long' })}
            </time>
          )}
          {activeWedding.location && <p className="mt-2">{activeWedding.location}</p>}
          <p className="mt-6 border-t border-secondary-100 pt-4 text-sm text-foreground-600">
            You can view the wedding details here. Contact the couple if you need to make changes.
          </p>
        </section>
      </AppShell>
    );
  }
  return <>{children}</>;
}
