import { isVideoItem } from '../monitorApi';
import type { MonitorPhoto } from '../types';

interface WallTabProps {
  photos: MonitorPhoto[];
  hidingId: string | null;
  onHide: (photo: MonitorPhoto) => void;
  onVideoState?: (id: string, playing: boolean) => void;
}

export default function WallTab({ photos, hidingId, onHide, onVideoState }: WallTabProps) {
  if (photos.length === 0) {
    return (
      <div className="px-4 pt-16 text-center">
        <div className="w-16 h-16 mx-auto flex items-center justify-center rounded-full bg-background-100 text-foreground-300">
          <i className="ri-tv-line text-2xl" />
        </div>
        <p className="text-sm text-foreground-700 mt-4">Nothing on the wall yet.</p>
        <p className="text-xs text-foreground-400 mt-1">Post a photo or video from the To check tab and it will appear here.</p>
      </div>
    );
  }

  return (
    <div className="px-4 pt-4 pb-10">
      <div className="grid grid-cols-2 gap-3">
        {photos.map((photo) => {
          const isVideo = isVideoItem(photo);
          return (
          <div key={photo.id} className="rounded-xl overflow-hidden border border-secondary-100 bg-white">
            <div className="relative">
              {isVideo ? (
                <div className="relative w-full aspect-square bg-foreground-950">
                  <video
                    key={photo.id}
                    src={photo.url}
                    muted
                    playsInline
                    preload="metadata"
                    aria-hidden="true"
                    onPlay={() => onVideoState?.(photo.id, true)}
                    onPause={() => onVideoState?.(photo.id, false)}
                    onEnded={() => onVideoState?.(photo.id, false)}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-foreground-950/25">
                    <span className="w-11 h-11 flex items-center justify-center rounded-full bg-white/90 text-foreground-900">
                      <i className="ri-play-fill text-lg" />
                    </span>
                  </span>
                </div>
              ) : (
                <img
                  key={photo.id}
                  src={photo.url}
                  alt={photo.caption || 'Photo on the wall'}
                  className="w-full aspect-square object-cover bg-background-100"
                />
              )}
              {photo.flagged && (
                <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-label font-semibold">
                  <i className="ri-flag-fill text-[9px]" />Flagged
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={hidingId === photo.id}
              onClick={() => onHide(photo)}
              className="w-full py-3 text-xs font-label font-medium text-foreground-700 bg-background-50 hover:bg-background-100 cursor-pointer whitespace-nowrap transition-colors border-t border-secondary-100 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {hidingId === photo.id
                ? <><i className="ri-loader-4-line animate-spin mr-1" />Hiding…</>
                : <><i className="ri-eye-off-line mr-1" />Hide</>}
            </button>
          </div>
          );
        })}
      </div>
    </div>
  );
}