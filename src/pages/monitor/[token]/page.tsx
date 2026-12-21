import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { usePageSeo } from '@/hooks/usePageSeo';
import { callMonitor, isVideoItem, weddingNameOf } from './monitorApi';
import { playMonitorChime, primeMonitorAudio, vibrateForNewPhotos } from './chime';
import type { MonitorPhoto, MonitorQueuePayload, MonitorStatusPayload } from './types';
import StartScreen from './components/StartScreen';
import CheckTab from './components/CheckTab';
import WallTab from './components/WallTab';

type Phase = 'loading' | 'inactive' | 'error' | 'start' | 'monitor';
type Tab = 'check' | 'wall';

interface MonitorInfo {
  weddingName: string;
  monitorName: string;
  pollSeconds: number;
  autoPost: boolean;
}

interface WakeLockLike {
  release: () => Promise<void>;
}

const EMPTY_QUEUE: { waiting: MonitorPhoto[]; recently_posted: MonitorPhoto[] } = {
  waiting: [],
  recently_posted: [],
};

/** Signed media links last 10 minutes; refresh a little before that. */
const QUEUE_URL_MAX_AGE_MS = 8 * 60 * 1000;

interface TrackedQueueItem {
  url: string;
  receivedAt: number;
}

/**
 * Public, phone-first view for the friend or planner looking after the photo
 * wall on the day. No login, no AppShell — the private token is the only key.
 */
export default function WallMonitorPage() {
  const { token = '' } = useParams<{ token: string }>();
  const [phase, setPhase] = useState<Phase>('loading');
  const [info, setInfo] = useState<MonitorInfo | null>(null);
  const [queue, setQueue] = useState(EMPTY_QUEUE);
  const [tab, setTab] = useState<Tab>('check');
  const [busy, setBusy] = useState(false);
  const [hidingId, setHidingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [toast, setToast] = useState('');
  const seenIds = useRef<Set<string> | null>(null);
  const wakeLock = useRef<WakeLockLike | null>(null);
  // The url each item is currently showing, and when that url was received.
  const queueUrls = useRef<Map<string, TrackedQueueItem>>(new Map());
  // Media that is playing right now must not be disturbed by a poll.
  const playingIds = useRef<Set<string>>(new Set());

  const handleVideoState = useCallback((id: string, playing: boolean) => {
    if (playing) playingIds.current.add(id);
    else playingIds.current.delete(id);
  }, []);

  /**
   * Fold a fresh poll into what is already on screen: items stay put with the
   * url they already have, new items arrive with their url, and items that
   * left the queue are dropped. Only a url older than the safety window is
   * replaced, and never while its media is playing.
   */
  const mergeQueue = useCallback((
    incoming: { waiting: MonitorPhoto[]; recently_posted: MonitorPhoto[] },
    current: { waiting: MonitorPhoto[]; recently_posted: MonitorPhoto[] },
  ) => {
    const now = Date.now();
    const currentById = new Map<string, MonitorPhoto>();
    [...current.waiting, ...current.recently_posted].forEach((item) => currentById.set(item.id, item));
    const keepIds = new Set<string>();

    const mergeList = (items: MonitorPhoto[]): MonitorPhoto[] => items.map((item) => {
      keepIds.add(item.id);
      const onScreen = currentById.get(item.id);

      if (!onScreen) {
        const cached = queueUrls.current.get(item.id);
        if (cached) return { ...item, url: cached.url };
        queueUrls.current.set(item.id, { url: item.url, receivedAt: now });
        return item;
      }

      if (playingIds.current.has(item.id)) return onScreen;

      const tracked = queueUrls.current.get(item.id) ?? { url: onScreen.url, receivedAt: now };
      if (now - tracked.receivedAt > QUEUE_URL_MAX_AGE_MS) {
        const refreshed = { url: item.url, receivedAt: now };
        queueUrls.current.set(item.id, refreshed);
        return { ...item, url: refreshed.url };
      }

      queueUrls.current.set(item.id, tracked);
      return { ...item, url: tracked.url };
    });

    const waiting = mergeList(incoming.waiting);
    const recently_posted = mergeList(incoming.recently_posted);

    Array.from(queueUrls.current.keys()).forEach((id) => {
      if (keepIds.has(id)) return;
      queueUrls.current.delete(id);
      playingIds.current.delete(id);
    });

    return { waiting, recently_posted };
  }, []);

  usePageSeo({
    title: 'Wall monitor — Vowora',
    description: 'Private phone view for the person looking after the wedding photo wall.',
    path: '/monitor',
    noindex: true,
  });

  // Keep the robots tag to a plain "noindex" for this private link.
  useEffect(() => {
    const meta = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (meta) meta.setAttribute('content', 'noindex');
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  }, []);

  const loadStatus = useCallback(async () => {
    if (!token) { setPhase('inactive'); return; }
    setPhase('loading');
    const response = await callMonitor<MonitorStatusPayload>(token, { action: 'status' });
    if (response.status === 404) { setPhase('inactive'); return; }
    if (!response.data) { setPhase('error'); return; }
    const data = response.data;
    setInfo({
      weddingName: weddingNameOf(data.wedding),
      monitorName: (data.monitor_name || '').trim() || 'there',
      pollSeconds: Number(data.poll_seconds) > 0 ? Number(data.poll_seconds) : 10,
      autoPost: data.auto_post_clean_photos === true,
    });
    setPhase('start');
  }, [token]);

  useEffect(() => { void loadStatus(); }, [loadStatus]);

  // Poll the queue once monitoring has started.
  useEffect(() => {
    if (phase !== 'monitor' || !token) return;
    let cancelled = false;

    const refresh = async (announce: boolean) => {
      const response = await callMonitor<MonitorQueuePayload>(token, { action: 'queue' });
      if (cancelled) return;
      if (response.status === 404) { setPhase('inactive'); return; }
      if (!response.data) return;

      const waiting = Array.isArray(response.data.waiting) ? response.data.waiting : [];
      const posted = Array.isArray(response.data.recently_posted) ? response.data.recently_posted : [];
      const previous = seenIds.current;
      if (announce && previous && waiting.some((photo) => !previous.has(photo.id))) {
        playMonitorChime();
        vibrateForNewPhotos();
      }
      seenIds.current = new Set(waiting.map((photo) => photo.id));
      setQueue((current) => mergeQueue({ waiting, recently_posted: posted }, current));
    };

    void refresh(false);
    const seconds = info?.pollSeconds ?? 10;
    const timer = window.setInterval(() => { void refresh(true); }, seconds * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [phase, token, info?.pollSeconds, mergeQueue]);

  // Keep the phone awake while the wall is being looked after.
  const requestWakeLock = useCallback(async () => {
    const api = (navigator as Navigator & {
      wakeLock?: { request?: (type: 'screen') => Promise<WakeLockLike> };
    }).wakeLock;
    if (!api?.request) return;
    try {
      wakeLock.current = await api.request('screen');
    } catch {
      /* not supported, or the browser said no — monitoring still works */
    }
  }, []);

  useEffect(() => {
    if (phase !== 'monitor') return;
    void requestWakeLock();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void requestWakeLock();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      const lock = wakeLock.current;
      wakeLock.current = null;
      if (lock) void lock.release().catch(() => {});
    };
  }, [phase, requestWakeLock]);

  // Show the pending count in the browser tab.
  useEffect(() => {
    if (phase !== 'monitor') return;
    const base = info?.weddingName || 'Wall monitor';
    const count = queue.waiting.length;
    document.title = count > 0 ? `(${count}) To check` : base;
    return () => { document.title = base; };
  }, [phase, queue.waiting.length, info?.weddingName]);

  const start = useCallback(() => {
    primeMonitorAudio();
    setMessage('');
    setPhase('monitor');
  }, []);

  const act = async (photo: MonitorPhoto, action: 'post' | 'dismiss' | 'hide') => {
    if (busy) return;
    if (action === 'hide') setHidingId(photo.id); else setBusy(true);
    setMessage('');
    const response = await callMonitor<{ ok: boolean }>(token, { action, asset_id: photo.id });
    setBusy(false);
    setHidingId(null);

    if (response.status === 404) { setPhase('inactive'); return; }
    if (response.status !== 200 || !response.data?.ok) {
      setMessage('That could not be updated. Check your connection and try again.');
      return;
    }

    if (action === 'post' && !queueUrls.current.has(photo.id)) {
      queueUrls.current.set(photo.id, { url: photo.url, receivedAt: Date.now() });
    }

    setQueue((current) => {
      if (action === 'hide') {
        return { ...current, recently_posted: current.recently_posted.filter((row) => row.id !== photo.id) };
      }
      return {
        waiting: current.waiting.filter((row) => row.id !== photo.id),
        recently_posted: action === 'post'
          ? [{ ...photo, on_wall: true }, ...current.recently_posted]
          : current.recently_posted,
      };
    });
    seenIds.current?.delete(photo.id);
    const noun = isVideoItem(photo) ? 'Video' : 'Photo';
    notify(action === 'post' ? 'Posted to the wall' : action === 'hide' ? `${noun} hidden` : `${noun} dismissed`);
  };

  const shell = (children: ReactNode) => (
    <div className="min-h-screen bg-background-50">{children}</div>
  );

  if (phase === 'loading') {
    return shell(
      <div className="min-h-screen flex items-center justify-center text-sm text-foreground-500">
        <i className="ri-loader-4-line animate-spin mr-2" />Loading…
      </div>,
    );
  }

  if (phase === 'inactive') {
    return shell(
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white border border-secondary-100 rounded-2xl p-6 text-center">
          <i className="ri-link-unlink text-3xl text-foreground-300" />
          <h1 className="font-heading text-xl text-foreground-900 mt-3">This monitor link isn&apos;t active</h1>
          <p className="text-sm text-foreground-500 mt-2">Ask the couple for a new one.</p>
        </div>
      </div>,
    );
  }

  if (phase === 'error' || !info) {
    return shell(
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white border border-secondary-100 rounded-2xl p-6 text-center">
          <i className="ri-wifi-off-line text-3xl text-foreground-300" />
          <h1 className="font-heading text-xl text-foreground-900 mt-3">We couldn&apos;t reach the photo wall</h1>
          <p className="text-sm text-foreground-500 mt-2">Check your connection and try again.</p>
          <button
            type="button"
            onClick={() => { void loadStatus(); }}
            className="mt-5 px-4 py-2.5 rounded-lg bg-primary-500 text-white text-sm font-label font-medium hover:bg-primary-600 cursor-pointer whitespace-nowrap transition-colors"
          >
            <i className="ri-refresh-line mr-1.5" />Try again
          </button>
        </div>
      </div>,
    );
  }

  if (phase === 'start') {
    return shell(<StartScreen weddingName={info.weddingName} monitorName={info.monitorName} onStart={start} />);
  }

  const pending = queue.waiting.length;

  return shell(
    <>
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-secondary-100">
        <div className="max-w-md mx-auto px-4 pt-3">
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-label uppercase tracking-widest text-foreground-400">Wall monitor</p>
              <h1 className="font-heading text-lg text-foreground-900 truncate">{info.weddingName}</h1>
            </div>
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-background-100 text-foreground-600 text-[11px] font-label whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />Live
            </span>
          </div>
          {info.autoPost && (
            <p className="text-[10px] text-foreground-400 mt-1">Clean photos and videos go up on their own — you only see ones that need a look.</p>
          )}
          <div className="flex items-stretch mt-3 -mb-px" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'check'}
              onClick={() => setTab('check')}
              className={`flex-1 flex items-center justify-center gap-2 py-3.5 text-sm font-label border-b-2 cursor-pointer whitespace-nowrap transition-colors ${
                tab === 'check' ? 'text-primary-600 border-primary-500 font-semibold' : 'text-foreground-500 border-transparent'
              }`}
            >
              To check
              {pending > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[10px] font-bold">{pending}</span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'wall'}
              onClick={() => setTab('wall')}
              className={`flex-1 flex items-center justify-center gap-2 py-3.5 text-sm font-label border-b-2 cursor-pointer whitespace-nowrap transition-colors ${
                tab === 'wall' ? 'text-primary-600 border-primary-500 font-semibold' : 'text-foreground-500 border-transparent'
              }`}
            >
              On the wall
              {queue.recently_posted.length > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-secondary-100 text-foreground-600 text-[10px] font-semibold">{queue.recently_posted.length}</span>
              )}
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-30 px-4 py-2.5 rounded-lg bg-foreground-900 text-white text-xs font-label whitespace-nowrap">
          <i className="ri-check-line mr-1.5" />{toast}
        </div>
      )}

      <main className="max-w-md mx-auto">
        {tab === 'check' ? (
          <CheckTab
            waiting={queue.waiting}
            busy={busy}
            message={message}
            onPost={(photo) => { void act(photo, 'post'); }}
            onDismiss={(photo) => { void act(photo, 'dismiss'); }}
            onVideoState={handleVideoState}
          />
        ) : (
          <WallTab
            photos={queue.recently_posted}
            hidingId={hidingId}
            onHide={(photo) => { void act(photo, 'hide'); }}
            onVideoState={handleVideoState}
          />
        )}
      </main>
    </>,
  );
}