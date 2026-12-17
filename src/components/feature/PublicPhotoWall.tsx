import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import QrCode from "@/components/feature/QrCode";
import { sharedPhotoUploadUrl } from "@/lib/sharedPhotoLink";
import { useFullscreen } from "@/hooks/useFullscreen";

type WallPhoto = {
  id: string;
  caption: string | null;
  url: string;
  media_type?: "photo" | "video";
};

type Wall = {
  title: string | null;
  hashtag: string | null;
  paused: boolean;
  duration: number;
  background: string;
  blur: boolean;
  shuffle: boolean;
  transition: string;
  photos: WallPhoto[];
  upload_token?: string | null;
};

/** Seconds between wall data reloads. */
const POLL_MS = 30000;
/** Refresh a stored link once it is older than this (signed links last 15 minutes). */
const URL_REFRESH_MS = 12 * 60 * 1000;
/** Safety limit while a video is on screen, in case it never fires "ended". */
const VIDEO_SAFETY_MS = 60 * 1000;

function isVideo(item: WallPhoto): boolean {
  if (item.media_type) return item.media_type === "video";
  return /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(item.url);
}

/**
 * Folds a freshly polled photo list into the one already on screen.
 * Links for items that are already loaded are kept so media never reloads
 * mid-playback; only links older than URL_REFRESH_MS are swapped.
 */
function mergePhotos(
  previous: WallPhoto[],
  incoming: WallPhoto[],
  currentId: string | null,
  receivedAt: Map<string, number>,
): WallPhoto[] {
  const now = Date.now();
  const existing = new Map(previous.map((item) => [item.id, item]));

  const merged = incoming.map((item) => {
    const prev = existing.get(item.id);
    if (!prev) {
      receivedAt.set(item.id, now);
      return item;
    }
    if (!receivedAt.has(item.id)) receivedAt.set(item.id, now);
    const received = receivedAt.get(item.id) ?? now;

    // Never swap the link of the item currently on screen.
    if (item.id === currentId) return { ...item, url: prev.url };
    if (now - received > URL_REFRESH_MS) {
      receivedAt.set(item.id, now);
      return item;
    }
    return { ...item, url: prev.url };
  });

  const keep = new Set(incoming.map((item) => item.id));
  Array.from(receivedAt.keys()).forEach((id) => {
    if (!keep.has(id)) receivedAt.delete(id);
  });

  return merged;
}

export default function PublicPhotoWall({
  slug,
}: {
  slug: string | undefined;
}) {
  const [wall, setWall] = useState<Wall | null>(null);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const { targetRef, isFullscreen, toggle: toggleFullscreen } = useFullscreen<HTMLElement>();

  const wallRef = useRef<Wall | null>(null);
  const receivedAtRef = useRef<Map<string, number>>(new Map());
  const currentIdRef = useRef<string | null>(null);
  const shuffleRef = useRef(false);
  const countRef = useRef(0);

  const advance = useCallback(() => {
    setIndex((current) => {
      const count = countRef.current;
      if (count <= 1) return 0;
      return shuffleRef.current
        ? (current + 1 + Math.floor(Math.random() * (count - 1))) % count
        : (current + 1) % count;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    wallRef.current = null;
    receivedAtRef.current = new Map();
    currentIdRef.current = null;
    setWall(null);
    setIndex(0);
    setError("");
    if (!slug) {
      setError("Photo wall unavailable.");
      return undefined;
    }

    async function load() {
      const { data, error: invokeError } = await supabase.functions.invoke(
        "public-photo-wall",
        { body: { slug } },
      );
      if (cancelled) return;

      if (invokeError || data?.error) {
        // Keep showing what is already on the wall if a poll fails.
        if (wallRef.current) return;
        setError(
          "Photo wall unavailable. Check with the couple that it is enabled.",
        );
        return;
      }

      const next = data as Wall;
      setError("");
      const previous = wallRef.current;

      if (!previous) {
        const now = Date.now();
        next.photos.forEach((item) => receivedAtRef.current.set(item.id, now));
        wallRef.current = next;
        setWall(next);
        return;
      }

      const currentId = currentIdRef.current;
      const merged: Wall = {
        ...next,
        photos: mergePhotos(
          previous.photos,
          next.photos,
          currentId,
          receivedAtRef.current,
        ),
      };
      wallRef.current = merged;
      setWall(merged);

      // Keep the slideshow parked on the same item across a reload.
      if (currentId) {
        const anchor = merged.photos.findIndex((item) => item.id === currentId);
        if (anchor >= 0) {
          setIndex(anchor);
        } else if (merged.photos.length) {
          setIndex((current) => Math.min(current, merged.photos.length - 1));
        } else {
          setIndex(0);
        }
      }
    }

    load();
    const timer = setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [slug]);

  const total = wall?.photos.length ?? 0;
  const photo = wall && total ? wall.photos[index % total] : undefined;
  const photoIsVideo = photo ? isVideo(photo) : false;
  const paused = wall?.paused === true;
  const duration = wall?.duration ?? 5000;
  const hasPhoto = Boolean(photo);

  useEffect(() => {
    currentIdRef.current = photo?.id ?? null;
    shuffleRef.current = wall?.shuffle === true;
    countRef.current = total;
  }, [photo?.id, wall?.shuffle, total]);

  // Photo slideshow: one timer per item, paused whenever a video is showing.
  useEffect(() => {
    if (paused || total === 0 || !hasPhoto || photoIsVideo) return undefined;
    const timer = setTimeout(advance, duration);
    return () => clearTimeout(timer);
  }, [paused, duration, total, index, hasPhoto, photoIsVideo, advance]);

  // Video: advance on "ended", with a 60 second safety net.
  useEffect(() => {
    if (!photoIsVideo || paused) return undefined;
    const timer = setTimeout(advance, VIDEO_SAFETY_MS);
    return () => clearTimeout(timer);
  }, [photo?.id, photoIsVideo, paused, index, advance]);

  const handleVideoEnd = useCallback(() => {
    if (paused) return;
    advance();
  }, [paused, advance]);

  const animation =
    wall?.transition === "fade"
      ? "wall-fade .5s ease"
      : wall?.transition === "slide"
        ? "wall-slide .5s ease"
        : undefined;

  return (
    <main
      ref={targetRef}
      style={{ background: wall?.background }}
      className={`min-h-screen w-full bg-black text-white flex flex-col p-5 relative${
        isFullscreen ? " fixed inset-0 z-[9999] h-screen overflow-auto" : ""
      }`}
    >
      {wall?.blur && photo && !photoIsVideo && (
        <img
          src={photo.url}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover blur-3xl opacity-30 pointer-events-none"
        />
      )}
      <style>{`@keyframes wall-fade{from{opacity:0}to{opacity:1}} @keyframes wall-slide{from{transform:translateX(5%);opacity:0}to{transform:translateX(0);opacity:1}}`}</style>
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl">{wall?.title}</h1>
          <p>{wall?.hashtag}</p>
        </div>
        <button
          type="button"
          className="bg-black/60 rounded-lg px-3 py-2 cursor-pointer whitespace-nowrap"
          onClick={toggleFullscreen}
          aria-pressed={isFullscreen}
        >
          {isFullscreen ? "Exit full screen" : "Full screen"}
        </button>
      </div>
      <div className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center py-4">
        {error ? (
          <p role="status">{error}</p>
        ) : !wall ? (
          <p role="status">Loading photo wall…</p>
        ) : !photo ? (
          <p>
            {wall.upload_token
              ? "Be the first to share a photo — scan the code below to upload."
              : "No published photos have been added to the wall yet."}
          </p>
        ) : (
          <figure className="w-full text-center">
            {photoIsVideo ? (
              <video
                key={photo.id}
                style={{ animation }}
                className="mx-auto max-h-[75vh] max-w-full object-contain"
                src={photo.url}
                autoPlay
                muted
                playsInline
                preload="auto"
                onEnded={handleVideoEnd}
                onError={handleVideoEnd}
              />
            ) : (
              <img
                key={photo.id}
                style={{ animation }}
                className="mx-auto max-h-[75vh] max-w-full object-contain"
                src={photo.url}
                alt={photo.caption || "Wedding photo"}
              />
            )}
            {photo.caption && (
              <figcaption className="mt-3">{photo.caption}</figcaption>
            )}
          </figure>
        )}
      </div>
      {wall?.upload_token && (
        <div className="relative z-20 w-full flex justify-center pb-1">
          <aside className="bg-white/95 text-stone-900 rounded-xl p-3 flex items-center gap-3 max-w-md">
            <QrCode
              value={sharedPhotoUploadUrl(wall.upload_token)}
              label="QR code to upload your photos"
              className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 [&>svg]:w-full [&>svg]:h-full"
            />
            <div className="text-left">
              <p className="text-sm font-semibold leading-snug">
                Share your photos of the day
              </p>
              <p className="text-xs text-stone-600 leading-snug mt-1">
                Scan the code to upload right from your phone.
              </p>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}