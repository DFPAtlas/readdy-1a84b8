import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HELP_TIPS } from '@/content/help/tips';

interface TipState {
  key: string | null;
  left: number;
  top: number;
  bottom: number;
}

const DESKTOP_WIDTH = 288;

function anchorRectFor(element: HTMLElement | null): Omit<TipState, 'key'> {
  if (element) {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, top: rect.top, bottom: rect.bottom };
  }
  return {
    left: window.innerWidth / 2,
    top: window.innerHeight / 2,
    bottom: window.innerHeight / 2,
  };
}

interface HelpPointerProps {
  /** `floating` is the round on-screen button; `inline` is a sidebar row. */
  variant?: 'floating' | 'inline';
  className?: string;
}

/**
 * A single pointer that explains the app in place: tap it, then tap whatever you
 * are unsure about. Elements carrying a data-help attribute get a dashed outline
 * while help mode is on, and the matching tip from HELP_TIPS is shown next to them.
 */
export default function HelpPointer({ variant = 'floating', className = '' }: HelpPointerProps) {
  const [armed, setArmed] = useState(false);
  const [tip, setTip] = useState<TipState | null>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Phones get a bottom sheet instead of an anchored popover.
  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobile(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  // Drive the dashed outlines and the help cursor from a body attribute.
  useEffect(() => {
    if (!armed) return undefined;
    document.body.setAttribute('data-help-armed', 'true');
    return () => document.body.removeAttribute('data-help-armed');
  }, [armed]);

  const openTip = useCallback((element: HTMLElement | null) => {
    const key = element?.getAttribute('data-help') || null;
    setTip({ key, ...anchorRectFor(element) });
    setArmed(false);
  }, []);

  // Capture the next click or tap so the control underneath never fires.
  useEffect(() => {
    if (!armed) return undefined;

    const handleClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const target = event.target as HTMLElement | null;
      if (!target || rootRef.current?.contains(target)) {
        setArmed(false);
        return;
      }
      openTip(target.closest('[data-help]') as HTMLElement | null);
    };

    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return;
      const active = document.activeElement as HTMLElement | null;
      const element = active?.closest?.('[data-help]') as HTMLElement | null;
      if (!element) return;
      event.preventDefault();
      event.stopPropagation();
      openTip(element);
    };

    document.addEventListener('click', handleClick, true);
    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('keydown', handleKey, true);
    };
  }, [armed, openTip]);

  // Escape leaves help mode or closes the open tip.
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (armed) setArmed(false);
      if (tip) setTip(null);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [armed, tip]);

  // A click anywhere outside closes the tip.
  useEffect(() => {
    if (!tip) return undefined;
    const handleDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (rootRef.current?.contains(target)) return;
      setTip(null);
    };
    document.addEventListener('mousedown', handleDown);
    return () => document.removeEventListener('mousedown', handleDown);
  }, [tip]);

  // Keep the popover beside its element, but never off screen.
  useLayoutEffect(() => {
    if (!tip || isMobile) {
      setPosition(null);
      return;
    }
    const node = popoverRef.current;
    if (!node) return;
    const margin = 12;
    const width = node.offsetWidth || DESKTOP_WIDTH;
    const height = node.offsetHeight;
    let left = Math.min(tip.left, window.innerWidth - margin - width);
    left = Math.max(margin, left);
    let top = tip.bottom + 8;
    if (top + height > window.innerHeight - margin) top = tip.top - 8 - height;
    top = Math.max(margin, top);
    setPosition({ top, left });
  }, [tip, isMobile]);

  useEffect(() => {
    if (!tip) return;
    closeRef.current?.focus({ preventScroll: true });
  }, [tip]);

  const content = tip?.key ? HELP_TIPS[tip.key] : undefined;

  const toggleArmed = () => {
    setTip(null);
    setArmed((prev) => !prev);
  };

  return (
    <div ref={rootRef} className={className}>
      {variant === 'inline' ? (
        <button
          type="button"
          onClick={toggleArmed}
          aria-label="What's this?"
          aria-pressed={armed}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-label transition-colors cursor-pointer whitespace-nowrap ${
            armed
              ? 'bg-accent-100 text-accent-900'
              : 'text-foreground-600 hover:bg-background-100 hover:text-foreground-900'
          }`}
        >
          <i
            className={`ri-cursor-line text-base w-5 text-center ${
              armed ? 'text-accent-600' : 'text-primary-400'
            }`}
          />
          What&apos;s this?
        </button>
      ) : (
      /* Floating pointer */
      <div className="fixed bottom-20 right-4 sm:bottom-6 sm:right-6 z-40 group">
        <span
          className="pointer-events-none absolute bottom-full right-0 mb-2 w-max max-w-[220px] rounded-lg bg-background-950 px-2.5 py-1.5 text-[11px] leading-snug text-background-50 opacity-0 translate-y-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0"
          aria-hidden="true"
        >
          What&apos;s this? Tap, then tap anything
        </span>
        <button
          type="button"
          onClick={toggleArmed}
          aria-label="What's this?"
          aria-pressed={armed}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            armed
              ? 'bg-accent-600 text-white'
              : 'bg-primary-500 text-white hover:bg-primary-600'
          }`}
        >
          <i className="ri-cursor-line text-xl" />
        </button>
      </div>
      )}

      {/* Help mode banner */}
      {armed && (
        <div
          className="fixed top-0 left-0 right-0 z-[60] bg-primary-500 text-white"
          aria-live="polite"
        >
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2">
            <p className="flex items-center gap-2 text-xs font-label sm:text-sm">
              <i className="ri-cursor-line text-sm" />
              Tap anything to see what it does
            </p>
            <button
              type="button"
              onClick={() => setArmed(false)}
              className="shrink-0 rounded-md px-2 py-1 text-xs font-label underline underline-offset-2 hover:bg-primary-600 cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Tip popover / bottom sheet */}
      {tip && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={content ? content.title : 'Help tip'}
          style={isMobile ? undefined : { top: position?.top ?? -9999, left: position?.left ?? -9999 }}
          className={
            isMobile
              ? 'fixed inset-x-3 bottom-3 z-[70] rounded-xl border border-secondary-200 bg-white p-4'
              : 'fixed z-[70] w-72 rounded-xl border border-secondary-200 bg-white p-4'
          }
        >
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-heading text-sm font-semibold text-foreground-900">
              {content ? content.title : 'No tip for this yet'}
            </h2>
            <button
              ref={closeRef}
              type="button"
              onClick={() => setTip(null)}
              aria-label="Close tip"
              className="w-6 h-6 shrink-0 flex items-center justify-center rounded-md text-foreground-400 hover:bg-background-100 hover:text-foreground-700 cursor-pointer"
            >
              <i className="ri-close-line text-base" />
            </button>
          </div>

          <p className="mt-1.5 text-xs leading-relaxed text-foreground-600 whitespace-pre-line">
            {content
              ? content.body
              : 'We haven\u2019t written a quick tip for this part yet. Open the Help Centre for the full guide.'}
          </p>

          {content?.articleSlug && (
            <Link
              to={`/app/help/${content.articleSlug}`}
              onClick={() => setTip(null)}
              className="mt-3 inline-flex items-center gap-1 text-xs font-label text-primary-600 hover:text-primary-700 cursor-pointer whitespace-nowrap"
            >
              Show me more
              <i className="ri-arrow-right-line text-sm" />
            </Link>
          )}
        </div>
      )}

      <style>{`
        @media (hover: hover) {
          body[data-help-armed="true"],
          body[data-help-armed="true"] * {
            cursor: help !important;
          }
        }
        body[data-help-armed="true"] [data-help] {
          outline: 2px dashed oklch(var(--primary-300));
          outline-offset: 3px;
        }
      `}</style>
    </div>
  );
}