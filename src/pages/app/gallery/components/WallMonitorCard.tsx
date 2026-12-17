import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { qrPngDataUrl, wallMonitorUrl } from '@/lib/sharedPhotoLink';

interface MonitorRow {
  token: string;
  monitor_name: string | null;
  enabled: boolean;
}

interface Props {
  weddingId: string;
  showToast: (msg: string) => void;
}

/**
 * Lets the couple hand the photo wall to a friend or the planner on the day: a
 * private phone link where that person posts or dismisses flagged photos without
 * the couple's login.
 */
export default function WallMonitorCard({ weddingId, showToast }: Props) {
  const [link, setLink] = useState<MonitorRow | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [qrSrc, setQrSrc] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [sendingInvite, setSendingInvite] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await supabase.from('gallery_wall_monitor_links')
        .select('token, monitor_name, enabled').eq('wedding_id', weddingId).maybeSingle();
      const row = (data as MonitorRow | null) || null;
      setLink(row);
      setNameDraft(row?.monitor_name || '');
    } catch {
      showToast('Could not load the wall monitor');
    } finally {
      setLoading(false);
    }
  }, [weddingId, showToast]);

  useEffect(() => { load(); }, [load]);

  const url = link ? wallMonitorUrl(link.token) : '';

  useEffect(() => {
    if (!url) { setQrSrc(''); return; }
    let cancelled = false;
    qrPngDataUrl(url, 512)
      .then((src) => { if (!cancelled) setQrSrc(src); })
      .catch(() => { if (!cancelled) setQrSrc(''); });
    return () => { cancelled = true; };
  }, [url]);

  const createLink = async () => {
    const name = nameDraft.trim();
    if (!name) { showToast('Add the monitor’s name first'); return; }
    setBusy(true);
    const { error } = await supabase.from('gallery_wall_monitor_links')
      .insert({ wedding_id: weddingId, monitor_name: name.slice(0, 80), enabled: true });
    setBusy(false);
    if (error) { showToast('Could not create the monitor link'); return; }
    showToast('Monitor link created');
    await load();
  };

  const updateRow = async (changes: { monitor_name?: string; enabled?: boolean }, done: string) => {
    setBusy(true);
    const { error } = await supabase.from('gallery_wall_monitor_links')
      .update(changes).eq('wedding_id', weddingId);
    setBusy(false);
    if (error) { showToast('Could not update the monitor link'); return; }
    showToast(done);
    await load();
  };

  const saveName = async () => {
    const name = nameDraft.trim();
    if (!name) { showToast('Add the monitor’s name first'); return; }
    if (name === (link?.monitor_name || '')) return;
    await updateRow({ monitor_name: name.slice(0, 80) }, 'Monitor name saved');
  };

  const replaceLink = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('rotate_gallery_wall_monitor_link', { p_wedding_id: weddingId });
    setBusy(false);
    setConfirmReplace(false);
    if (error) { showToast('Could not replace the link'); return; }
    showToast('New link created — the old one no longer works');
    await load();
  };

  const copyLink = () => {
    navigator.clipboard.writeText(url)
      .then(() => showToast('Link copied'), () => showToast('Could not copy'));
  };

  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim());

  const sendInvite = async () => {
    const email = inviteEmail.trim();
    if (!emailLooksValid) { showToast('Enter an email address first'); return; }
    setSendingInvite(true);
    try {
      const { data, error } = await supabase.functions.invoke('wall-monitor', {
        body: { action: 'send_invite', wedding_id: weddingId, email },
      });
      if (error) {
        showToast(error.message || 'The email couldn’t be sent. Please try again.');
        return;
      }
      const result = (data || {}) as { ok?: boolean; sent_to?: string; error?: string; message?: string };
      if (result.ok) {
        showToast(`Link sent to ${result.sent_to || email}`);
        setInviteEmail('');
        return;
      }
      showToast(result.error || result.message || 'The email couldn’t be sent. Please try again.');
    } catch {
      showToast('The email couldn’t be sent. Please try again.');
    } finally {
      setSendingInvite(false);
    }
  };

  return (
    <div data-help="gallery-wall-monitor" className="bg-white border border-secondary-100 rounded-xl p-5">
      <h3 className="font-heading text-base font-semibold text-foreground-900 mb-1">Wall monitor</h3>
      <p className="text-xs text-foreground-500 mb-4">
        Pick someone to check guest photos on the day. They get a private link for their phone. Flagged photos beep,
        and they tap Post or Dismiss.
      </p>

      {loading ? (
        <p className="text-xs text-foreground-400">Loading…</p>
      ) : !link ? (
        <div className="space-y-3">
          <div>
            <label htmlFor="wall-monitor-name" className="text-[11px] font-label text-foreground-500 mb-1 block">Monitor&apos;s name</label>
            <input
              id="wall-monitor-name"
              type="text"
              value={nameDraft}
              maxLength={80}
              placeholder="e.g. Uncle Rob"
              onChange={(e) => setNameDraft(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-secondary-200 text-sm text-foreground-800 outline-none box-border"
            />
          </div>
          <button
            disabled={busy || !nameDraft.trim()}
            onClick={createLink}
            className="px-3 py-2 rounded-lg bg-primary-500 text-white text-xs font-label font-medium hover:bg-primary-600 cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <i className="ri-user-add-line mr-1.5" />Create monitor link
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <label htmlFor="wall-monitor-name-edit" className="text-[11px] font-label text-foreground-500 mb-1 block">Monitor&apos;s name</label>
            <div className="flex gap-2">
              <input
                id="wall-monitor-name-edit"
                type="text"
                value={nameDraft}
                maxLength={80}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={saveName}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-secondary-200 text-sm text-foreground-800 outline-none box-border"
              />
              <button
                disabled={busy || !nameDraft.trim() || nameDraft.trim() === (link.monitor_name || '')}
                onClick={saveName}
                className="px-3 py-2 rounded-lg border border-secondary-200 text-xs text-foreground-700 hover:bg-background-100 cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                Save
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-foreground-700">
              Monitor link is active
              <span className="block text-[10px] text-foreground-400">Switching it off stops the link working</span>
            </span>
            <button
              disabled={busy}
              onClick={() => updateRow({ enabled: !link.enabled }, link.enabled ? 'Monitor link switched off' : 'Monitor link switched on')}
              aria-pressed={link.enabled}
              className={`w-9 h-5 rounded-full relative transition-colors cursor-pointer disabled:opacity-60 ${link.enabled ? 'bg-primary-500' : 'bg-secondary-300'}`}
            >
              <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${link.enabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </button>
          </div>

          {link.enabled && (
            <>
              {qrSrc ? (
                <img
                  src={qrSrc}
                  alt="QR code for the wall monitor link"
                  width={160}
                  height={160}
                  className="w-40 h-40 mx-auto"
                />
              ) : (
                <div className="w-40 h-40 mx-auto rounded-lg bg-background-100 flex items-center justify-center text-foreground-300">
                  <i className="ri-qr-code-line text-2xl" />
                </div>
              )}
              <p className="text-[11px] text-foreground-500 break-all text-center">{url}</p>
              <div className="flex justify-center">
                <button
                  onClick={copyLink}
                  className="px-3 py-1.5 rounded-lg border border-secondary-200 text-xs text-foreground-700 hover:bg-background-100 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <i className="ri-file-copy-line mr-1" />Copy link
                </button>
              </div>

              <div className="pt-3 border-t border-secondary-100">
                <label htmlFor="wall-monitor-invite-email" className="text-[11px] font-label text-foreground-500 mb-1 block">
                  Send the link by email
                </label>
                <div className="flex gap-2">
                  <input
                    id="wall-monitor-invite-email"
                    type="email"
                    name="email"
                    value={inviteEmail}
                    placeholder="monitor@example.com"
                    autoComplete="off"
                    onChange={(e) => setInviteEmail(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendInvite(); } }}
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-secondary-200 text-sm text-foreground-800 outline-none box-border"
                  />
                  <button
                    disabled={sendingInvite || !emailLooksValid}
                    onClick={sendInvite}
                    className="px-3 py-2 rounded-lg bg-primary-500 text-white text-xs font-label font-medium hover:bg-primary-600 cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {sendingInvite ? <i className="ri-loader-4-line animate-spin mr-1" /> : <i className="ri-mail-send-line mr-1" />}
                    {sendingInvite ? 'Sending…' : 'Send'}
                  </button>
                </div>
                <p className="text-[10px] text-foreground-400 mt-1">
                  They get the private monitor link in a short email.
                </p>
              </div>
            </>
          )}

          {confirmReplace ? (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
              <p className="mb-2">The old link and any phone using it will stop working.</p>
              <div className="flex gap-2">
                <button disabled={busy} onClick={replaceLink} className="px-3 py-1.5 rounded-lg bg-amber-600 text-white cursor-pointer whitespace-nowrap disabled:opacity-60">Replace link</button>
                <button onClick={() => setConfirmReplace(false)} className="px-3 py-1.5 rounded-lg border border-amber-300 cursor-pointer whitespace-nowrap">Cancel</button>
              </div>
            </div>
          ) : (
            <button onClick={() => setConfirmReplace(true)} className="text-[11px] text-foreground-500 underline cursor-pointer">Replace link</button>
          )}
        </div>
      )}
    </div>
  );
}