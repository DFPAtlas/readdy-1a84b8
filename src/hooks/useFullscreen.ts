import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * How the page is currently filling the screen.
 * - `native`   → the browser's own full screen mode
 * - `fallback` → the element fills the viewport because the browser refused or
 *                does not support native full screen (embedded frames, iOS)
 */
export type FullscreenMode = 'none' | 'native' | 'fallback';

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
};

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  mozFullScreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  mozCancelFullScreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
};

const CHANGE_EVENTS = [
  'fullscreenchange',
  'webkitfullscreenchange',
  'mozfullscreenchange',
  'MSFullscreenChange',
];

function activeFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as FullscreenDocument;
  return (
    doc.fullscreenElement ??
    doc.webkitFullscreenElement ??
    doc.mozFullScreenElement ??
    doc.msFullscreenElement ??
    null
  );
}

/**
 * Full screen for a display surface such as the live photo wall.
 *
 * Native full screen is attempted first. When the browser blocks it (a page
 * shown inside an iframe, for example) the hook falls back to filling the
 * window itself, so the control always does something visible.
 */
export function useFullscreen<T extends HTMLElement = HTMLDivElement>() {
  const targetRef = useRef<T | null>(null);
  const [mode, setMode] = useState<FullscreenMode>('none');
  const isFullscreen = mode !== 'none';

  const exit = useCallback(async () => {
    const doc = document as FullscreenDocument;
    try {
      if (activeFullscreenElement()) {
        if (typeof doc.exitFullscreen === 'function') {
          await doc.exitFullscreen();
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          await doc.webkitExitFullscreen();
        } else if (typeof doc.mozCancelFullScreen === 'function') {
          await doc.mozCancelFullScreen();
        } else if (typeof doc.msExitFullscreen === 'function') {
          await doc.msExitFullscreen();
        }
      }
    } catch {
      // Leaving full screen can reject if it was never actually entered.
    }
    setMode('none');
  }, []);

  const enter = useCallback(async () => {
    const element = targetRef.current as FullscreenElement | null;
    if (!element) return;

    try {
      if (typeof element.requestFullscreen === 'function') {
        await element.requestFullscreen();
        setMode('native');
        return;
      }
      if (typeof element.webkitRequestFullscreen === 'function') {
        await element.webkitRequestFullscreen();
        setMode('native');
        return;
      }
      if (typeof element.msRequestFullscreen === 'function') {
        await element.msRequestFullscreen();
        setMode('native');
        return;
      }
      if (typeof element.mozRequestFullScreen === 'function') {
        await element.mozRequestFullScreen();
        setMode('native');
        return;
      }
    } catch {
      // Blocked or unsupported — fall through to filling the window instead.
    }

    setMode('fallback');
  }, []);

  const toggle = useCallback(() => {
    if (mode === 'none') {
      void enter();
    } else {
      void exit();
    }
  }, [mode, enter, exit]);

  // Keep the state in step with what the browser actually did, including when
  // the viewer leaves full screen with Escape or the platform gesture.
  useEffect(() => {
    const handler = () => {
      const active = activeFullscreenElement();
      if (active && active === (targetRef.current as Element | null)) {
        setMode('native');
        return;
      }
      setMode((previous) => (previous === 'fallback' ? previous : 'none'));
    };
    CHANGE_EVENTS.forEach((event) => document.addEventListener(event, handler));
    return () => {
      CHANGE_EVENTS.forEach((event) => document.removeEventListener(event, handler));
    };
  }, []);

  // The window-filling mode behaves like full screen: Escape leaves it and the
  // page behind must not scroll.
  useEffect(() => {
    if (mode !== 'fallback') return undefined;

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMode('none');
    };
    window.addEventListener('keydown', handleKey);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [mode]);

  return { targetRef, mode, isFullscreen, toggle, enter, exit };
}

export default useFullscreen;