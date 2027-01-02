import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import AppShell from '@/components/feature/AppShell';
import { useActiveWedding } from '@/hooks/useActiveWedding';
import { supabase } from '@/lib/supabase';
import { countInvalidSeatingAssignments } from '@/lib/seatingAttendance';
import type { SeatingPlan, FinalisationCheck, SeatingPublication } from '@/types/seating';
import { PLAN_STATUS_LABELS, EVENT_TYPE_LABELS, AUDIT_STATUS_COLOURS, AUDIT_STATUS_LABELS } from '@/types/seating';

interface LookupCodeRow { guest_name: string; table: string; seat_label: string | null; code: string }

// Personal "find your table" codes for the public lookup page. Codes are derived
// server-side and stay the same for this publication, so they can be reprinted.
function LookupCodesPanel({ weddingId, planId }: { weddingId: string; planId: string }) {
  const [codes, setCodes] = useState<LookupCodeRow[] | null>(null);
  const [lookupUrl, setLookupUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const load = async () => {
    setLoading(true); setError('');
    const { data, error: fnErr } = await supabase.functions.invoke('seating-lookup-codes', { body: { wedding_id: weddingId, plan_id: planId } });
    setLoading(false);
    if (fnErr || !data || data.error) { setError((data && data.error) || 'Could not load lookup codes. Please try again.'); return; }
    setCodes((data.codes || []) as LookupCodeRow[]);
    setLookupUrl(data.lookup_path ? `${window.location.origin}${data.lookup_path}` : '');
  };

  const downloadCsv = () => {
    if (!codes) return;
    const cell = (v: string | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = ['Guest,Table,Seat,Table code', ...codes.map((c) => [c.guest_name, c.table, c.seat_label, c.code].map(cell).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'table-lookup-codes.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(lookupUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard unavailable */ }
  };

  return (
    <div className="card-default mb-6">
      <h2 className="font-label text-sm font-semibold text-foreground-900 mb-1">Guest table codes</h2>
      <p className="text-xs text-foreground-500 mb-4">Guests find their table on your wedding website with their name and a personal code. Share each guest&rsquo;s code with them, for example on their invitation or by message.</p>
      {codes === null ? (
        <button onClick={load} disabled={loading} className="btn-outline text-xs py-2 cursor-pointer whitespace-nowrap disabled:opacity-50">
          {loading ? <><i className="ri-loader-4-line animate-spin mr-1" />Loading codes…</> : <><i className="ri-key-2-line mr-1" />Show table codes</>}
        </button>
      ) : (
        <div className="space-y-3">
          {lookupUrl && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-foreground-500">Lookup page:</span>
              <a href={lookupUrl} target="_blank" rel="noreferrer" className="text-primary-600 hover:text-primary-700 break-all">{lookupUrl}</a>
              <button onClick={copyLink} className="text-foreground-500 hover:text-foreground-700 cursor-pointer whitespace-nowrap"><i className="ri-file-copy-line mr-0.5" />{copied ? 'Copied' : 'Copy'}</button>
            </div>
          )}
          {codes.length === 0 ? (
            <p className="text-xs text-foreground-500">No guests are seated on this plan yet.</p>
          ) : (
            <>
              <div className="max-h-80 overflow-auto border border-secondary-100 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-background-50 text-foreground-500 sticky top-0"><tr><th className="text-left font-label font-medium px-3 py-2">Guest</th><th className="text-left font-label font-medium px-3 py-2">Table</th><th className="text-left font-label font-medium px-3 py-2">Code</th></tr></thead>
                  <tbody>
                    {codes.map((c) => (
                      <tr key={`${c.guest_name}-${c.code}`} className="border-t border-secondary-100">
                        <td className="px-3 py-2 text-foreground-800">{c.guest_name}</td>
                        <td className="px-3 py-2 text-foreground-600">{c.table}{c.seat_label ? ` · Seat ${c.seat_label}` : ''}</td>
                        <td className="px-3 py-2 font-mono tracking-wider text-foreground-900">{c.code}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button onClick={downloadCsv} className="btn-outline text-xs py-2 cursor-pointer whitespace-nowrap"><i className="ri-download-2-line mr-1" />Download CSV</button>
            </>
          )}
        </div>
      )}
      {error && <p className="text-xs text-red-600 mt-3" role="alert">{error}</p>}
    </div>
  );
}

export default function SeatingPublishPage() {
  const { planId } = useParams<{ planId: string }>();
  const navigate = useNavigate();
  const { weddingId, loading: weddingLoading } = useActiveWedding();

  const [plan, setPlan] = useState<SeatingPlan | null>(null);
  const [publication, setPublication] = useState<SeatingPublication | null>(null);
  const [checks, setChecks] = useState<FinalisationCheck[]>([]);
  const [audience, setAudience] = useState('secure_portal');
  const [allowPublicLookup, setAllowPublicLookup] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  // "Plan not found" only once the lookup has finished, not while it is running.
  const [loaded, setLoaded] = useState(false);

  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [portalVisible, setPortalVisible] = useState(false);
  useEffect(() => {
    let active = true;
    setLoaded(false);
    setLoadFailed(false);
    setPlan(null);
    setPublication(null);
    setAllowPublicLookup(false);
    setAudience('secure_portal');
    if (!weddingId || !planId) return;
    (async () => {
      // Independent lookups run together (they used to run one after another), and
      // the page renders once with its full checklist instead of growing as each lands.
      const [planRes, pubRes, assignsRes, guestsRes, tablesRes, conflictsRes, settingsRes] = await Promise.all([
        supabase.from('seating_plans').select('*').eq('id', planId).eq('wedding_id', weddingId).maybeSingle(),
        supabase.from('seating_publications').select('*').eq('seating_plan_id', planId).eq('wedding_id', weddingId).eq('status', 'published').is('disabled_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('seating_assignments').select('guest_id, table_id', { count: 'exact' }).eq('plan_id', planId).eq('wedding_id', weddingId),
        supabase.from('guests').select('id, rsvp_status', { count: 'exact' }).eq('wedding_id', weddingId).eq('status', 'active'),
        supabase.from('seating_tables').select('id, capacity', { count: 'exact' }).eq('plan_id', planId).eq('wedding_id', weddingId).is('archived_at', null),
        supabase.from('seating_conflicts').select('id').eq('wedding_id', weddingId).eq('seating_plan_id', planId).eq('severity', 'critical').in('status', ['open', 'reviewed']),
        supabase.from('guest_portal_settings').select('portal_enabled, seating_enabled, seating_emergency_disabled, seating_reveal_at').eq('wedding_id', weddingId).maybeSingle(),
      ]);
      if (!active) return;
      if (planRes.error || pubRes.error || conflictsRes.error || settingsRes.error ||
          [assignsRes, guestsRes, tablesRes].some(r => r.error || !r.data || r.count !== r.data.length)) {
        throw new Error('Incomplete checklist');
      }
      const settings = settingsRes.data;
      setPortalVisible(Boolean(settings?.portal_enabled && settings.seating_enabled !== false &&
        !settings.seating_emergency_disabled && (!settings.seating_reveal_at || Date.parse(settings.seating_reveal_at) <= Date.now())));
      const p = planRes.data;
      const pub = pubRes.data;
      const assigns = assignsRes.data;
      const guests = guestsRes.data;
      const tables = tablesRes.data;
      const conflicts = conflictsRes.data;

      const tablesData = tables || [];
      const tableIds = new Set(tablesData.map(t => t.id));
      const seatedIds = new Set((assigns || []).filter(a => tableIds.has(a.table_id)).map(a => a.guest_id));
      const unseated = (guests || []).filter(g => g.rsvp_status === 'accepted' && !seatedIds.has(g.id));
      const pending = (guests || []).filter(g => g.rsvp_status === 'pending' && !seatedIds.has(g.id));
      const duplicate = new Set((assigns || []).map(a => a.guest_id)).size !== assigns?.length;
      const invalidAssignments = countInvalidSeatingAssignments(guests || [], tablesData, assigns || []);
      const checksList: FinalisationCheck[] = [
        { id: 'all_seated', label: 'All attending guests seated', status: unseated.length === 0 ? 'passed' : 'failed', detail: unseated.length === 0 ? 'All confirmed guests are seated.' : `${unseated.length} guest${unseated.length > 1 ? 's' : ''} unseated.` },
        { id: 'pending', label: 'Pending RSVPs', status: pending.length ? 'warning' : 'passed', detail: pending.length ? `${pending.length} pending without seats. These do not block publication.` : 'No pending guests need seats.' },
        { id: 'valid_assignments', label: 'All assigned guests and tables are valid', status: invalidAssignments ? 'failed' : 'passed', detail: invalidAssignments ? `${invalidAssignments} assignment(s) reference a declined or inactive guest or an unavailable table. Review seating before publishing.` : 'All assigned guests and tables are valid.' },
        { id: 'no_duplicates', label: 'No duplicate assignments', status: duplicate ? 'failed' : 'passed', detail: duplicate ? 'A guest has multiple assignments.' : 'No duplicate guests.' },
        { id: 'no_over_capacity', label: 'No over-capacity tables', status: tablesData.every((t) => t.capacity >= (assigns || []).filter((a: { table_id: string }) => a.table_id === t.id).length) ? 'passed' : 'failed', detail: tablesData.every((t) => t.capacity >= (assigns || []).filter((a: { table_id: string }) => a.table_id === t.id).length) ? 'All tables within capacity.' : 'Some tables exceed capacity.' },
        { id: 'no_critical_conflicts', label: 'No critical conflicts', status: (conflicts || []).length === 0 ? 'passed' : 'failed', detail: (conflicts || []).length === 0 ? 'No critical conflicts.' : `${(conflicts || []).length} critical conflict(s) unresolved.` },
        { id: 'has_version', label: 'Version snapshot exists', status: 'not_tested', detail: 'A version will be created on publish.' },
        { id: 'public_names_safe', label: 'Table names are guest-safe', status: 'not_tested', detail: 'Review table names for private notes.' },
        { id: 'lookup_configured', label: 'Guest lookup configured', status: 'not_tested', detail: 'Configure on this page.' },
      ];
      if (pub) {
        setPublication(pub as SeatingPublication);
        setAudience(pub.audience_settings?.audience === 'none' ? 'none' : 'secure_portal');
        setAllowPublicLookup(pub.lookup_settings?.mode === 'name_code');
      }
      setChecks(checksList);
      if (p) setPlan(p as SeatingPlan);
      setLoaded(true);
    })().catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [weddingId, planId, retry]);

  const hasBlockers = checks.some((c) => c.status === 'failed');

  const changePublication = async (publish: boolean) => {
    if (!planId || !weddingId || !plan || publishing || (publish && hasBlockers)) return;
    setPublishing(true);
    setToast(null);
    try {
      const { data, error } = await supabase.rpc('set_seating_publication', {
        p_wedding_id: weddingId, p_plan_id: planId, p_revision: plan.revision,
        p_publish: publish, p_audience: audience,
        p_public_lookup: audience === 'secure_portal' && allowPublicLookup,
        p_publication_id: publication?.id ?? null,
      });
      if (error || data?.plan?.id !== planId || data.plan.is_published !== publish ||
          (publish && !data.publication?.seating_plan_version_id)) {
        const reasons = ['Table capacity exceeded', 'Confirmed guests still need seats',
          'Check assigned guests and tables', 'Duplicate seating assignments', 'Resolve critical conflicts first', 'Resolve or configure hard seating rules before publishing'];
        setToast(reasons.includes(error?.message ?? '') ? error!.message : 'Could not confirm publication status. Refresh the plan and check access before retrying.');
        return;
      }
      setPlan(data.plan);
      setPublication(data.publication);
      setToast(publish ? 'Plan published successfully!' : 'Publication disabled. Plan returned to working status.');
    } catch {
      setToast('Could not confirm publication status. Refresh the plan before retrying.');
    } finally {
      setPublishing(false);
    }
  };

  if (loadFailed) return <AppShell><div role="alert" className="p-6">
    Could not verify the publication checks. <button className="underline" onClick={() => setRetry(n => n + 1)}>Retry</button>
  </div></AppShell>;

  if (weddingLoading || (!plan && !loaded && !!weddingId && !!planId)) {
    return <AppShell><div key="loading" className="h-[calc(100vh-80px)] flex items-center justify-center"><i className="ri-loader-4-line animate-spin text-xl text-foreground-400" /></div></AppShell>;
  }
  if (!plan) {
    return <AppShell><div className="h-[calc(100vh-80px)] flex flex-col items-center justify-center"><p className="text-sm text-foreground-500 mb-4">Plan not found</p><button onClick={() => navigate('/app/seating')} className="btn-outline text-xs py-2 cursor-pointer whitespace-nowrap">Back</button></div></AppShell>;
  }

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto px-4 py-8">
        <button onClick={() => navigate(`/app/seating/plans/${planId}`)} className="text-xs text-foreground-500 hover:text-foreground-700 cursor-pointer mb-2 whitespace-nowrap"><i className="ri-arrow-left-line mr-1" />Back to workspace</button>
        <h1 className="font-heading text-2xl text-foreground-900 mb-1">Publish seating plan</h1>
        <p className="text-sm text-foreground-500 mb-8">{plan.name} · {EVENT_TYPE_LABELS[plan.event_type]} · {PLAN_STATUS_LABELS[plan.status]}</p>

        {/* Finalisation checklist */}
        <div className="card-default mb-6">
          <h2 className="font-label text-sm font-semibold text-foreground-900 mb-4">Finalisation checklist</h2>
          <div className="space-y-2">
            {checks.map((check) => (
              <div key={check.id} className="flex items-start gap-3 py-2">
                <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-label font-semibold flex-shrink-0 mt-0.5 ${AUDIT_STATUS_COLOURS[check.status]}`}>{AUDIT_STATUS_LABELS[check.status]}</span>
                <div>
                  <p className="text-xs font-label font-medium text-foreground-900">{check.label}</p>
                  <p className="text-[11px] text-foreground-500">{check.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Audience & lookup */}
        <div className="card-default mb-6">
          <h2 className="font-label text-sm font-semibold text-foreground-900 mb-4">Audience & lookup settings</h2>
          <div className="space-y-4">
            <div>
              <label className="text-xs font-label font-medium text-foreground-700 block mb-1">Guest access</label>
              <div className="flex gap-3">
                <label className="flex items-center gap-2 text-xs text-foreground-700 cursor-pointer"><input type="radio" name="audience" checked={audience === 'secure_portal'} onChange={() => setAudience('secure_portal')} className="accent-primary-500" />Secure portal only</label>
                <label className="flex items-center gap-2 text-xs text-foreground-700 cursor-pointer"><input type="radio" name="audience" checked={audience === 'none'} onChange={() => { setAudience('none'); setAllowPublicLookup(false); }} className="accent-primary-500" />Disabled</label>
              </div>
            </div>
            <div>
              <label className="flex items-center gap-2 text-xs text-foreground-700 cursor-pointer"><input type="checkbox" disabled={audience === 'none'} checked={allowPublicLookup} onChange={(e) => setAllowPublicLookup(e.target.checked)} className="rounded accent-primary-500" />Allow public lookup (name + code)</label>
              {allowPublicLookup && (
                <p className="text-[11px] text-amber-600 mt-1 ml-6"><i className="ri-error-warning-line mr-1" />Public lookup is accessible to anyone with a guest&rsquo;s name and lookup code. Use with caution.</p>
              )}
            </div>
          </div>
        </div>

        {(!portalVisible || audience === 'none') && (
          <p className="text-sm mb-4" role="status">Guest portal seating is hidden. Publishing does not enable it or change your reveal settings.</p>
        )}

        {/* Publication status */}
        {publication && (
          <div className="card-default mb-6 border-accent-200">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 flex items-center justify-center rounded-lg bg-accent-50 text-accent-600"><i className="ri-global-line text-sm" /></div>
              <div>
                <p className="font-label text-sm font-semibold text-foreground-900">Currently published</p>
                <p className="text-xs text-foreground-500">Published {publication.published_at ? new Date(publication.published_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'just now'}</p>
              </div>
            </div>
            <button disabled={publishing} onClick={() => changePublication(false)} className="btn-outline text-xs py-2 text-red-600 border-red-200 hover:bg-red-50 cursor-pointer whitespace-nowrap"><i className="ri-close-circle-line mr-1.5" />Unpublish & return to working</button>
          </div>
        )}

        {publication?.status === 'published' && (publication.lookup_settings as Record<string, unknown> | null)?.mode === 'name_code' && weddingId && planId && (
          <LookupCodesPanel weddingId={weddingId} planId={planId} />
        )}

        {/* Publish button */}
        {!publication || publication.status === 'disabled' ? (
          <button
            onClick={() => changePublication(true)}
            disabled={publishing || hasBlockers}
            className="w-full sm:w-auto px-6 py-3 bg-accent-500 text-white rounded-lg text-sm font-label font-semibold hover:bg-accent-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            {publishing ? <><i className="ri-loader-4-line animate-spin mr-2" />Publishing...</> : hasBlockers ? <><i className="ri-lock-line mr-2" />Resolve failed checks to publish</> : <><i className="ri-send-plane-line mr-2" />Publish seating plan</>}
          </button>
        ) : null}

        {toast && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg bg-foreground-800 text-white text-xs max-w-md">
            <i className="ri-information-line text-sm" /><span>{toast}</span><button onClick={() => setToast(null)} className="ml-2 text-white/70 cursor-pointer"><i className="ri-close-line" /></button>
          </div>
        )}
      </div>
    </AppShell>
  );
}