import { supabase } from '@/lib/supabase';

export interface VideoLimits {
  maxBytes?: number;
  maxSeconds?: number;
}

export interface VideoUploadInput {
  uploadUrl: string;
  token: string;
  file: File;
  name: string;
  caption: string;
  limits: VideoLimits;
}

export type VideoUploadResult =
  | { ok: true }
  | { ok: false; error: string; rateLimited?: boolean };

/** Reads a video's length in seconds without uploading it. */
export function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const element = document.createElement('video');
    element.preload = 'metadata';
    element.muted = true;
    element.style.position = 'fixed';
    element.style.left = '-9999px';
    element.style.width = '1px';
    element.style.height = '1px';
    element.setAttribute('aria-hidden', 'true');
    document.body.appendChild(element);

    let settled = false;
    const finish = (result: number | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      element.removeAttribute('src');
      try { element.load(); } catch { /* nothing to release */ }
      element.remove();
      URL.revokeObjectURL(url);
      if (result === null) reject(new Error('duration unavailable'));
      else resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), 15000);

    element.onloadedmetadata = () => {
      const seconds = Number(element.duration);
      finish(Number.isFinite(seconds) && seconds > 0 ? seconds : null);
    };
    element.onerror = () => finish(null);
    element.src = url;
  });
}

function megabytes(bytes: number): number {
  return Math.max(1, Math.round(bytes / (1024 * 1024)));
}

/**
 * Videos go straight from the phone to storage: ask the function for a signed
 * upload, send the file to that slot, then tell the function it has arrived.
 */
export async function uploadSharedVideo({
  uploadUrl, token, file, name, caption, limits,
}: VideoUploadInput): Promise<VideoUploadResult> {
  let duration: number;
  try {
    duration = await readVideoDuration(file);
  } catch {
    return { ok: false, error: 'We couldn’t read that video. Please try another file.' };
  }

  if (limits.maxSeconds && duration > limits.maxSeconds) {
    return { ok: false, error: `That video is too long (max ${limits.maxSeconds} seconds)` };
  }
  if (limits.maxBytes && file.size > limits.maxBytes) {
    return { ok: false, error: `That video is too large (max ${megabytes(limits.maxBytes)} MB)` };
  }

  try {
    const startRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'start_video',
        token,
        name,
        caption,
        size: file.size,
        type: file.type,
        duration,
      }),
    });
    const startData = (await startRes.json().catch(() => null)) as { path?: string; upload_token?: string; error?: string } | null;
    if (!startRes.ok) {
      return {
        ok: false,
        error: String(startData?.error || 'That video could not be started. Please try again.'),
        rateLimited: startRes.status === 429,
      };
    }
    const path = String(startData?.path || '');
    const uploadToken = String(startData?.upload_token || '');
    if (!path || !uploadToken) {
      return { ok: false, error: 'That video could not be started. Please try again.' };
    }

    const { error: storageError } = await supabase.storage
      .from('private')
      .uploadToSignedUrl(path, uploadToken, file, { contentType: file.type });
    if (storageError) {
      return { ok: false, error: storageError.message || 'The video didn’t finish uploading. Please try again.' };
    }

    const finishRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'finish_video', token, name, caption, path }),
    });
    const finishData = (await finishRes.json().catch(() => null)) as { success?: boolean; error?: string } | null;
    if (!finishRes.ok || !finishData?.success) {
      return {
        ok: false,
        error: String(finishData?.error || 'The video didn’t finish uploading. Please try again.'),
        rateLimited: finishRes.status === 429,
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not reach the upload service. Check your connection and try again.' };
  }
}