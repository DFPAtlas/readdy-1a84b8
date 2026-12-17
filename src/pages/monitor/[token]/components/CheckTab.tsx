import { useEffect, useRef } from 'react';
import { formatUploadedAt, isVideoItem, readableLabel } from '../monitorApi';
import type { MonitorPhoto } from '../types';

interface CheckTabProps {
  waiting: MonitorPhoto[];
  busy: boolean;
  message: string;
  onPost: (photo: MonitorPhoto) => void;
  onDismiss: (photo: MonitorPhoto) => void;
  onVideoState?: (id: string, playing: boolean) => void;
}

export default function CheckTab({ waiting, busy, message, onPost, onDismiss, onVideoState }: CheckTabProps) {
  const current = waiting[0];
  const shownId = useRef<string | null>(null);

  // When a different item takes the screen (or the tab closes), the one that
  // left is no longer playing, so polls may refresh its url again.
  useEffect(() => {
    const previous = shownId.current;
    shownId.current = current?.id ?? null;
    return () => {
      if (previous) onVideoState?.(previous, false);
    };
  }, [current?.id, onVideoState]);

  if (!current) {
    return (
      <div className="px-4 pt-16 text-center">
        <div className="w-16 h-16 mx-auto flex items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <i className="ri-check-double-line text-2xl" />
        </div>
        <p className="text-sm text-foreground-700 mt-4">All clear. New photos and videos will appear here.</p>
        <p className="text-xs text-foreground-400 mt-1">This page keeps checking — leave it open.</p>
      </div>
    );
  }

  const uploaded = formatUploadedAt(current.uploaded_at);
  const safety = readableLabel(current.safety_label);
  const isVideo = isVideoItem(current);

  return (
    <div className="pb-40">
      <div className="px-4 pt-4">
        <div className="relative rounded-2xl overflow-hidden bg-background-100 border border-secondary-100">
          {isVideo ? (
            <video
              key={current.id}
              src={current.url}
              controls
              playsInline
              preload="metadata"
              aria-label={current.caption || 'Guest video waiting to be checked'}
              onPlay={() => onVideoState?.(current.id, true)}
              onPause={() => onVideoState?.(current.id, false)}
              onEnded={() => onVideoState?.(current.id, false)}
              className="w-full max-h-[58vh] object-contain bg-foreground-950"
            />
          ) : (
            <img
              key={current.id}
              src={current.url}
              alt={current.caption || 'Guest photo waiting to be checked'}
              className="w-full max-h-[58vh] object-contain bg-foreground-950"
            />
          )}
          {isVideo && (
            <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-foreground-950/80 text-white text-[10px] font-label font-semibold">
              <i className="ri-video-line text-[10px]" />Video
            </span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-foreground-600">
          <i className="ri-user-line text-foreground-400" />
          <span className="font-label">{current.uploaded_by || 'A guest'}</span>
          {uploaded && (
            <>
              <span className="text-foreground-300">·</span>
              <span className="text-foreground-500">{uploaded}</span>
            </>
          )}
        </div>

        {current.caption && (
          <p className="text-sm text-foreground-800 mt-2 leading-relaxed">{current.caption}</p>
        )}

        {current.flagged && (
          <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200">
            <i className="ri-flag-fill text-[11px]" />
            <span className="text-[11px] font-label font-semibold">Flagged</span>
            {safety && <span className="text-[11px] text-red-600">· {safety}</span>}
          </div>
        )}

        <p className="text-[11px] text-foreground-400 mt-4">
          {waiting.length} {waiting.length === 1 ? 'item' : 'items'} to check
        </p>

        {message && <p role="alert" className="text-xs text-red-600 mt-2">{message}</p>}
      </div>

      <div className="fixed inset-x-0 bottom-0 border-t border-secondary-100 bg-white">
        <div className="max-w-md mx-auto px-4 py-3" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
          <div className="flex gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => onPost(current)}
              className="flex-1 py-4 rounded-xl bg-emerald-600 text-white text-base font-label font-semibold hover:bg-emerald-700 cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <i className={`${busy ? 'ri-loader-4-line animate-spin' : 'ri-check-line'} mr-1.5`} />Post to wall
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onDismiss(current)}
              className="flex-1 py-4 rounded-xl bg-secondary-100 text-foreground-800 text-base font-label font-semibold hover:bg-secondary-200 cursor-pointer whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <i className="ri-close-line mr-1.5" />Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}