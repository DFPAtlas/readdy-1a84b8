import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { edgeFunctionUrl } from '@/lib/edgeFunctions';
import { preparePhotoForUpload } from '@/lib/sharedPhotoLink';
import { usePageSeo } from '@/hooks/usePageSeo';
import { uploadSharedVideo } from './uploadVideo';

// Wedding-wide photo upload page, opened from the live photo wall QR code or a
// printed table card. Everything goes through the gallery-shared-upload Edge
// Function, and every photo or video waits for the couple's approval.
const UPLOAD_URL = edgeFunctionUrl('gallery-shared-upload');
const MAX_FILES = 10;
const NAME_KEY = 'vowora.sharedUpload.name';
const IMAGE_TYPES = 'image/jpeg,image/png,image/webp,image/heic,image/heif';
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];

interface LinkStatus {
  title: string;
  window: 'open' | 'not_open' | 'closed';
  photos_allowed: boolean;
  max_bytes: number;
  videos_allowed?: boolean;
  video_max_bytes?: number;
  video_max_seconds?: number;
  video_types?: string[] | null;
}
type FileState = 'waiting' | 'uploading' | 'done' | 'error';

function readSavedName(): string {
  try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; }
}

function isVideoFile(file: File): boolean {
  return file.type.startsWith('video/');
}

function megabytes(bytes: number): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)));
}

export default function SharedPhotoUploadPage() {
  const { token } = useParams<{ token: string }>();
  usePageSeo({ title: 'Share your photos — Vowora', description: 'Send your wedding photos and videos to the couple.', path: '/photos', noindex: true });
  const [status, setStatus] = useState<LinkStatus | null>(null);
  const [mode, setMode] = useState<'loading' | 'unavailable' | 'error' | 'ready'>('loading');
  const [name, setName] = useState(readSavedName);
  const [caption, setCaption] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [states, setStates] = useState<FileState[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [videoUploading, setVideoUploading] = useState(false);
  const [doneCount, setDoneCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch(UPLOAD_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'status', token }) })
      .then(async (res) => {
        if (cancelled) return;
        const data = (await res.json().catch(() => null)) as (LinkStatus & { available?: boolean }) | null;
        if (res.ok && data?.available) { setStatus(data as LinkStatus); setMode('ready'); }
        else setMode(res.status === 404 ? 'unavailable' : 'error');
      })
      .catch(() => { if (!cancelled) setMode('error'); });
    return () => { cancelled = true; };
  }, [token]);

  const chooseFiles = (list: FileList | null) => {
    const videosAllowed = status?.videos_allowed === true;
    const chosen = Array.from(list || []).filter((f) => f.type.startsWith('image/') || (videosAllowed && isVideoFile(f)));
    setMessage(chosen.length > MAX_FILES ? `You can share up to ${MAX_FILES} items at a time — we've picked the first ${MAX_FILES}.` : '');
    const kept = chosen.slice(0, MAX_FILES);
    setFiles(kept);
    setStates(kept.map(() => 'waiting'));
    setErrors(kept.map(() => ''));
    setDoneCount(0);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !files.length || busy) return;
    const trimmed = name.trim();
    if (trimmed.length < 2) { setMessage('Please add your name so the couple know who shared the photos.'); return; }
    try { localStorage.setItem(NAME_KEY, trimmed); } catch { /* optional convenience */ }
    setBusy(true);
    setMessage('');
    let ok = 0;
    const next = [...states];
    const nextErrors = [...errors];

    for (let i = 0; i < files.length; i++) {
      if (next[i] === 'done') { ok++; continue; }
      const file = files[i];

      if (isVideoFile(file)) {
        next[i] = 'uploading';
        setStates([...next]);
        setVideoUploading(true);
        const result = await uploadSharedVideo({
          uploadUrl: UPLOAD_URL,
          token,
          file,
          name: trimmed,
          caption: caption.trim(),
          limits: { maxBytes: status?.video_max_bytes, maxSeconds: status?.video_max_seconds },
        });
        setVideoUploading(false);
        if (result.ok) {
          next[i] = 'done';
          nextErrors[i] = '';
          ok++;
          setStates([...next]);
          setErrors([...nextErrors]);
          continue;
        }
        next[i] = 'error';
        nextErrors[i] = result.error;
        setStates([...next]);
        setErrors([...nextErrors]);
        setMessage(result.error);
        if (result.rateLimited) break;
        continue;
      }

      next[i] = 'uploading';
      setStates([...next]);
      try {
        const blob = await preparePhotoForUpload(file);
        const form = new FormData();
        form.append('token', token);
        form.append('name', trimmed);
        if (caption.trim()) form.append('caption', caption.trim());
        form.append('file', blob, blob === file ? file.name : 'photo.jpg');
        const res = await fetch(UPLOAD_URL, { method: 'POST', body: form });
        const data = (await res.json().catch(() => null)) as { success?: boolean; error?: string } | null;
        if (res.ok && data?.success) { next[i] = 'done'; nextErrors[i] = ''; ok++; }
        else {
          next[i] = 'error';
          nextErrors[i] = String(data?.error || 'Some photos could not be uploaded.');
          setMessage(String(data?.error || 'Some photos could not be uploaded.'));
          if (res.status === 429) { setStates([...next]); setErrors([...nextErrors]); break; }
        }
      } catch {
        next[i] = 'error';
        nextErrors[i] = 'Could not reach the upload service. Check your connection and try again.';
        setMessage('Could not reach the upload service. Check your connection and try again.');
      }
      setStates([...next]);
      setErrors([...nextErrors]);
    }
    setDoneCount(ok);
    setBusy(false);
  };

  const shell = (children: ReactNode) => (
    <main className="min-h-screen bg-background-50 flex items-start sm:items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-secondary-100 p-6">{children}</div>
    </main>
  );

  if (mode === 'loading') return shell(<p className="text-sm text-foreground-500 text-center"><i className="ri-loader-4-line animate-spin mr-2" />Loading…</p>);
  if (mode === 'unavailable') return shell(
    <div className="text-center">
      <i className="ri-link-unlink text-3xl text-foreground-300" />
      <h1 className="font-heading text-xl text-foreground-900 mt-2">This link isn&apos;t active</h1>
      <p className="text-sm text-foreground-500 mt-2">The couple may have switched it off or replaced it. If you have a personal invitation link, you can share photos from its Gallery page.</p>
    </div>,
  );
  if (mode === 'error' || !status) return shell(
    <div className="text-center">
      <h1 className="font-heading text-xl text-foreground-900">Something went wrong</h1>
      <p className="text-sm text-foreground-500 mt-2">Please refresh the page or try again in a moment.</p>
    </div>,
  );

  const videosAllowed = status.videos_allowed === true;
  const extraVideoTypes = (status.video_types || []).filter((t) => typeof t === 'string' && t.startsWith('video/'));
  const accept = videosAllowed
    ? [IMAGE_TYPES, ...VIDEO_TYPES, ...extraVideoTypes].filter((t, i, all) => all.indexOf(t) === i).join(',')
    : IMAGE_TYPES;
  const videoLimitText = [
    status.video_max_seconds ? `${status.video_max_seconds} seconds` : '',
    status.video_max_bytes ? `${megabytes(status.video_max_bytes)} MB` : '',
  ].filter(Boolean).join(' and ');

  const closedText = !status.photos_allowed
    ? 'Photo sharing is switched off for now.'
    : status.window === 'not_open' ? "Photo sharing hasn't opened yet — check back on the day."
    : status.window === 'closed' ? 'Photo sharing has closed. Thank you!' : '';
  const allDone = files.length > 0 && doneCount === files.length;

  return shell(
    <>
      <p className="text-[11px] font-label uppercase tracking-widest text-foreground-400 text-center">
        {videosAllowed ? 'Share your photos and videos' : 'Share your photos'}
      </p>
      <h1 className="font-heading text-2xl text-foreground-900 text-center mt-1">{status.title}</h1>
      {closedText ? (
        <p className="text-sm text-foreground-600 text-center mt-4">{closedText}</p>
      ) : allDone ? (
        <div className="text-center mt-6">
          <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center"><i className="ri-check-line text-2xl" /></div>
          <p className="text-sm text-foreground-800 mt-3">
            Thank you! {doneCount === 1 ? 'Your 1 item has' : `Your ${doneCount} items have`} been sent to the couple.
          </p>
          <p className="text-xs text-foreground-500 mt-1">They&apos;ll appear once the couple approve them.</p>
          <button type="button" onClick={() => { setFiles([]); setStates([]); setErrors([]); setCaption(''); setDoneCount(0); }} className="mt-5 px-4 py-2 rounded-lg border border-secondary-200 text-sm text-foreground-700 cursor-pointer">Share more</button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="uploader-name" className="block text-xs font-label text-foreground-600 mb-1">Your name</label>
            <input id="uploader-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" required
              className="w-full px-3 py-2.5 text-sm border border-secondary-200 rounded-lg" placeholder="So the couple know who to thank" />
          </div>
          <div>
            <label htmlFor="photo-files" className="block text-xs font-label text-foreground-600 mb-1">
              {videosAllowed ? `Photos and videos (up to ${MAX_FILES})` : `Photos (up to ${MAX_FILES})`}
            </label>
            <input id="photo-files" type="file" accept={accept} multiple
              onChange={(e) => chooseFiles(e.target.files)} className="w-full text-sm" />
            {videosAllowed && videoLimitText && (
              <p className="text-[11px] text-foreground-400 mt-1">Videos up to {videoLimitText}.</p>
            )}
            {files.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {files.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="text-xs text-foreground-600">
                    <div className="flex justify-between gap-2">
                      <span className="truncate">
                        {isVideoFile(f) && <i className="ri-video-line mr-1 text-foreground-400" />}
                        {f.name}
                      </span>
                      <span className="whitespace-nowrap">
                        {states[i] === 'done' ? '✓ Sent'
                          : states[i] === 'uploading' ? (isVideoFile(f) ? 'Uploading…' : 'Uploading…')
                          : states[i] === 'error' ? 'Failed' : ''}
                      </span>
                    </div>
                    {errors[i] && <p className="text-[11px] text-red-600 mt-0.5">{errors[i]}</p>}
                  </li>
                ))}
              </ul>
            )}
            {videoUploading && (
              <p className="text-[11px] text-foreground-500 mt-1">
                <i className="ri-loader-4-line animate-spin mr-1" />Uploading video… this can take a minute
              </p>
            )}
          </div>
          <div>
            <label htmlFor="photo-caption" className="block text-xs font-label text-foreground-600 mb-1">Caption <span className="text-foreground-400">(optional)</span></label>
            <input id="photo-caption" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200}
              className="w-full px-3 py-2.5 text-sm border border-secondary-200 rounded-lg" placeholder="e.g. First dance!" />
          </div>
          {message && <p role="alert" className="text-xs text-red-600">{message}</p>}
          <button type="submit" disabled={busy || files.length === 0}
            className="w-full py-3 rounded-lg bg-primary-500 text-white text-sm font-label font-semibold disabled:opacity-50 cursor-pointer">
            {busy ? 'Sending…' : files.length > 1 ? `Send ${files.length} ${videosAllowed ? 'items' : 'photos'}` : 'Send'}
          </button>
          <p className="text-[11px] text-foreground-400 text-center">
            Everything is sent privately to the couple and only appears after they approve it. Location details are removed where your browser allows.
          </p>
        </form>
      )}
    </>,
  );
}